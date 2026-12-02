/*
 * Configuração da plataforma editável no painel de admin (sem mexer no código).
 * Só tipos e leitura/validação: usado no servidor e nos formulários do admin.
 */

export type AiProviderId = "groq" | "gemini" | "openrouter" | "openai" | "deploy";
export const AI_PROVIDER_IDS: AiProviderId[] = ["groq", "gemini", "openrouter", "openai", "deploy"];
export const AI_PROVIDER_LABEL: Record<AiProviderId, string> = { groq: "Groq", gemini: "Google Gemini", openrouter: "OpenRouter", openai: "OpenAI", deploy: "Z.ai GLM (deploy.com)" };

export type ChainEntry = { provider: AiProviderId; model: string; enabled: boolean };
export type AiChain = { text?: ChainEntry[]; vision?: ChainEntry[] };

export type Limits = { mochilaQuotaMb: number; kambaPerDay: number };
export const DEFAULT_LIMITS: Limits = { mochilaQuotaMb: 100, kambaPerDay: 0 };

export type Catalog = { institutions?: string[]; subjects?: string[] };

export const MODEL_RE = /^[A-Za-z0-9._:/-]{2,100}$/;

/** Lista de modelos válida, ou undefined (usa a ordem por defeito do código). */
export function parseChainList(raw: unknown): ChainEntry[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 8) return undefined;
  const out: ChainEntry[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") return undefined;
    const { provider, model, enabled } = e as Record<string, unknown>;
    if (!AI_PROVIDER_IDS.includes(provider as AiProviderId) || typeof model !== "string" || !MODEL_RE.test(model) || typeof enabled !== "boolean") return undefined;
    out.push({ provider: provider as AiProviderId, model, enabled });
  }
  return out;
}

export function parseAiChain(raw: unknown): AiChain {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { text: parseChainList(o.text), vision: parseChainList(o.vision) };
}

export function parseLimits(raw: unknown): Limits {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const q = Number(o.mochila_quota_mb);
  const k = Number(o.kamba_per_day);
  return {
    mochilaQuotaMb: Number.isFinite(q) && q >= 10 && q <= 2000 ? Math.round(q) : DEFAULT_LIMITS.mochilaQuotaMb,
    kambaPerDay: Number.isFinite(k) && k >= 0 && k <= 500 ? Math.round(k) : DEFAULT_LIMITS.kambaPerDay,
  };
}

function textList(raw: unknown, max: number, len: number): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== "string") continue;
    const t = v.trim().replace(/\s+/g, " ").slice(0, len);
    const k = t.toLocaleLowerCase("pt");
    if (t.length < 2 || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= max) break;
  }
  return out.length ? out : undefined;
}

export function parseCatalog(raw: unknown): Catalog {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { institutions: textList(o.institutions, 150, 120), subjects: textList(o.subjects, 80, 80) };
}

/** Texto com um item por linha → lista limpa (para os campos do admin). */
export function linesToList(text: string, max: number, len: number): string[] {
  return textList(text.split(/\r?\n/), max, len) ?? [];
}
