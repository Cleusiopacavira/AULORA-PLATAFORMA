import "server-only";
import { createClient } from "@/lib/supabase/server";

/*
 * Histórico de conversas da AULORA AI (tabelas ai_conversations / ai_messages,
 * criadas por supabase-config/sql/03_ai_historico.sql). Se as tabelas ainda não
 * existirem, tudo continua a funcionar, só que sem guardar o histórico.
 */

export type ConversationSummary = { id: string; title: string; updated_at: string };
export type HistoryTurn = { role: "user" | "assistant"; content: string };

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CONTENT = 40_000;

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** Tabela inexistente (Postgres 42P01 ou PostgREST PGRST205). */
export function isMissingTable(error: { code?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

function logError(scope: string, error: { code?: string; message?: string } | null) {
  if (error && !isMissingTable(error)) console.error(`[AULORA AI] histórico (${scope}):`, error.message);
}

/** Título a partir da primeira pergunta: primeira linha, até 60 caracteres. */
export function titleFrom(text: string): string {
  const line = text.trim().split("\n")[0].replace(/\s+/g, " ").trim() || "Nova conversa";
  return line.length > 60 ? `${line.slice(0, 57).trimEnd()}…` : line;
}

export async function listConversations(): Promise<{ available: boolean; items: ConversationSummary[] }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) {
    logError("listar", error);
    return { available: !isMissingTable(error), items: [] };
  }
  return { available: true, items: data ?? [] };
}

export async function getConversation(id: string): Promise<{ id: string; turns: HistoryTurn[] } | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const { data: conv } = await supabase.from("ai_conversations").select("id").eq("id", id).maybeSingle();
  if (!conv) return null;
  const { data, error } = await supabase
    .from("ai_messages")
    .select("role, content")
    .eq("conversation_id", id)
    .order("id")
    .limit(400);
  logError("abrir", error);
  return { id, turns: (data ?? []) as HistoryTurn[] };
}

/**
 * Garante a conversa onde gravar: usa a indicada (se for do utilizador) ou cria uma nova.
 * Devolve null se o histórico não estiver disponível (gravar é sempre opcional).
 */
export async function ensureConversation(
  supabase: SupabaseClient,
  userId: string,
  requestedId: unknown,
  firstQuestion: string
): Promise<string | null> {
  if (typeof requestedId === "string" && UUID_RE.test(requestedId)) {
    const { data } = await supabase
      .from("ai_conversations")
      .select("id")
      .eq("id", requestedId)
      .eq("user_id", userId)
      .maybeSingle();
    if (data) return data.id as string;
  }
  const { data, error } = await supabase
    .from("ai_conversations")
    .insert({ user_id: userId, title: titleFrom(firstQuestion) })
    .select("id")
    .single();
  if (error) {
    logError("criar", error);
    return null;
  }
  return data.id as string;
}

export async function saveMessage(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string,
  role: HistoryTurn["role"],
  content: string
) {
  const text = content.trim().slice(0, MAX_CONTENT);
  if (!text) return;
  const { error } = await supabase
    .from("ai_messages")
    .insert({ conversation_id: conversationId, user_id: userId, role, content: text });
  logError("gravar", error);
  if (!error) {
    await supabase
      .from("ai_conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", conversationId)
      .eq("user_id", userId);
  }
}
