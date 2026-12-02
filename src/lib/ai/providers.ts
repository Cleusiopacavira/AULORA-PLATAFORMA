import "server-only";
import OpenAI from "openai";
import { AI_LIMITS, type AiProvider } from "./config";

/** Cliente (SDK da OpenAI) para qualquer fornecedor compatível. Sem novas tentativas: em caso de falha passa-se ao seguinte. */
export function aiClient(provider: AiProvider): OpenAI {
  return new OpenAI({ apiKey: provider.apiKey, baseURL: provider.baseURL, maxRetries: 0, timeout: 60_000 });
}

/**
 * A API compatível com OpenAI do Gemini só aproveita UMA mensagem de sistema: com duas, a primeira
 * (as instruções) é ignorada. Para o Gemini, junta todas as mensagens de sistema numa só, no início.
 * Os outros fornecedores recebem as mensagens como estão.
 */
export function adaptMessages(
  provider: AiProvider,
  messages: OpenAI.Chat.ChatCompletionMessageParam[]
): OpenAI.Chat.ChatCompletionMessageParam[] {
  if (provider.id !== "gemini") return messages;
  const isSystem = (m: OpenAI.Chat.ChatCompletionMessageParam) => m.role === "system" || m.role === "developer";
  const system = messages.filter(isSystem);
  if (system.length <= 1) return messages;
  const merged: OpenAI.Chat.ChatCompletionSystemMessageParam = {
    role: "system",
    content: system.map((m) => (typeof m.content === "string" ? m.content : "")).join("\n\n---\n\n"),
  };
  return [merged, ...messages.filter((m) => !isSystem(m))];
}

type RpcCapable = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<unknown> };
export type AiRoute = "chat" | "plan" | "flashcards" | "kamba" | "kamba_chat" | "lab" | "research";

/**
 * Regista um pedido à AI (fornecedor, modelo, ok/erro, tempo) para o painel de admin.
 * Nunca guarda o conteúdo e nunca falha: se o registo não existir ou der erro, segue em frente.
 */
export async function logAiRequest(supabase: RpcCapable, route: AiRoute, provider: AiProvider, ok: boolean, ms: number, error?: unknown) {
  try {
    const message =
      error instanceof OpenAI.APIError ? `${error.status ?? ""} ${error.message}`.trim() : error instanceof Error ? error.message : error ? String(error) : null;
    await supabase.rpc("log_ai_request", {
      p_route: route,
      p_provider: provider.id,
      p_model: provider.model,
      p_ok: ok,
      p_ms: Math.max(0, Math.round(ms)),
      p_error: message ? message.slice(0, 300) : null,
    });
  } catch {
    /* sem registo */
  }
}

export function logProviderError(provider: AiProvider, error: unknown) {
  const tag = `[AULORA AI] ${provider.label} (${provider.model})`;
  if (error instanceof OpenAI.APIError) {
    console.error(`${tag} falhou ${error.status ?? ""}:`, error.message);
  } else {
    console.error(`${tag} falhou:`, error instanceof Error ? error.message : error);
  }
}

// Limite simples por utilizador, partilhado pela conversa e pela criação de planos.
// Em produção serverless cada instância tem o seu contador; para um limite global, guardar na base de dados.
const usage = new Map<string, number[]>();

export function rateLimited(userId: string, limit: number = AI_LIMITS.messagesPerHour): boolean {
  const now = Date.now();
  const recent = (usage.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= limit) {
    usage.set(userId, recent);
    return true;
  }
  recent.push(now);
  usage.set(userId, recent);
  return false;
}

type RpcClient = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
};

/**
 * Conta uma mensagem à AI e diz se o utilizador passou o limite por hora.
 * Usa o contador atómico da base de dados (ai_consume, SQL 06), partilhado por todas as
 * instâncias do servidor; se ainda não existir, usa o limite em memória desta instância.
 */
export async function aiQuotaExceeded(supabase: RpcClient, userId: string, limit: number): Promise<boolean> {
  const { data, error } = await supabase.rpc("ai_consume", { p_limit: limit });
  if (!error) return data !== true;
  const missing = ["PGRST202", "42883"].includes(error.code ?? "");
  if (!missing) console.error("[AULORA AI] ai_consume:", error.message);
  return rateLimited(userId, limit);
}
