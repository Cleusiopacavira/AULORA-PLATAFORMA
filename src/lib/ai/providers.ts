import "server-only";
import OpenAI from "openai";
import { AI_LIMITS, type AiProvider } from "./config";

/** Cliente (SDK da OpenAI) para qualquer fornecedor compatível. Sem novas tentativas: em caso de falha passa-se ao seguinte. */
export function aiClient(provider: AiProvider): OpenAI {
  return new OpenAI({ apiKey: provider.apiKey, baseURL: provider.baseURL, maxRetries: 0, timeout: 60_000 });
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

export function rateLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (usage.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= AI_LIMITS.messagesPerHour) {
    usage.set(userId, recent);
    return true;
  }
  recent.push(now);
  usage.set(userId, recent);
  return false;
}
