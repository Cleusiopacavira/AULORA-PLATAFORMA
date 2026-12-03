import "server-only";
import OpenAI from "openai";
import type { AiProvider } from "./config";

/*
 * Resiliência do motor AULORA AI (o mesmo para todas as rotas):
 *   * Pausa automática: um fornecedor/modelo que responde 429 (limite), 5xx ou excede o tempo
 *     fica em pausa (Retry-After ou 30–60 s) e passa para o fim da fila — deixa de se gastar uma
 *     tentativa que ia falhar, e o estudante recebe a resposta mais depressa.
 *   * Limite até à primeira palavra: se um fornecedor não começa a responder a tempo, desiste-se
 *     dele e passa-se ao seguinte (em vez de deixar o estudante à espera).
 *   * Cada pedido tem um id e cada tentativa um número (registo da Saúde da AI).
 * A pausa vive na memória da instância do servidor (cada instância aprende sozinha).
 */

/** Tempo máximo até à primeira palavra (streaming). */
export const FIRST_TOKEN_MS = 12_000;
/** Tempo máximo de um pedido sem streaming (texto / fotos). */
export const TEXT_TIMEOUT_MS = 30_000;
export const VISION_TIMEOUT_MS = 45_000;

const cooldown = new Map<string, number>();
const keyOf = (p: AiProvider) => `${p.id}:${p.model}`;

/** Fornecedores pela ordem configurada, com os que estão em pausa no fim (nunca fica sem nenhum). */
export function orderProviders(list: AiProvider[]): AiProvider[] {
  const now = Date.now();
  const ready = list.filter((p) => (cooldown.get(keyOf(p)) ?? 0) <= now);
  const paused = list.filter((p) => (cooldown.get(keyOf(p)) ?? 0) > now).sort((a, b) => (cooldown.get(keyOf(a)) ?? 0) - (cooldown.get(keyOf(b)) ?? 0));
  return [...ready, ...paused];
}

/** Decide a pausa a partir do erro (status HTTP, Retry-After, tempo excedido). */
export function noteResult(provider: AiProvider, ok: boolean, error?: unknown) {
  const key = keyOf(provider);
  if (ok) {
    cooldown.delete(key);
    return;
  }
  let ms = 0;
  if (error instanceof OpenAI.APIError) {
    const status = error.status ?? 0;
    const retryAfter = Number(error.headers?.get?.("retry-after"));
    if (status === 429) ms = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 300) * 1000 : 60_000;
    else if (status >= 500) ms = 30_000;
    else if (status === 401 || status === 403 || status === 404) ms = 10 * 60_000; // chave/modelo errado
  } else if (error instanceof Error && /abort|timeout|timed out/i.test(`${error.name} ${error.message}`)) {
    ms = 30_000;
  }
  if (ms) cooldown.set(key, Date.now() + ms);
}

/**
 * Sinal para uma tentativa em streaming: cancela se o estudante cancelar OU se não chegar a
 * primeira palavra a tempo. Chamar `touch()` a cada pedaço recebido e `clear()` no fim.
 */
export function attemptGuard(parent: AbortSignal, firstTokenMs = FIRST_TOKEN_MS) {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort(parent.reason);
  if (parent.aborted) ctrl.abort(parent.reason);
  else parent.addEventListener("abort", onAbort, { once: true });
  let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => ctrl.abort(new Error("timeout: sem resposta a tempo")), firstTokenMs);
  return {
    signal: ctrl.signal,
    touch() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    },
    clear() {
      if (timer) clearTimeout(timer);
      timer = null;
      parent.removeEventListener("abort", onAbort);
    },
  };
}

/** Sinal com tempo máximo para pedidos sem streaming. */
export const timeoutSignal = (parent: AbortSignal, ms: number) => AbortSignal.any([parent, AbortSignal.timeout(ms)]);

/** Um pedido do estudante: id para agrupar as tentativas e contador de tentativas. */
export function aiRequest() {
  const id = crypto.randomUUID();
  let n = 0;
  return { id, next: () => ++n };
}
export type AiRequestMeta = { requestId: string; attempt: number };
