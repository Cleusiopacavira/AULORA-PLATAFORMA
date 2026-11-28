/*
 * Histórico da AULORA AI guardado no browser (localStorage), por utilizador.
 * Usado enquanto as tabelas do histórico não existem no Supabase
 * (supabase-config/sql/03_ai_historico.sql). Depois disso, o histórico passa a ficar na conta.
 */

export type LocalTurn = { role: "user" | "assistant"; content: string };
export type LocalConversation = { id: string; title: string; updated_at: string; turns: LocalTurn[] };

const MAX_CONVERSATIONS = 50;
const MAX_TURNS = 200;

const storageKey = (userId: string) => `aulora-ai-historico:v1:${userId}`;

export function titleFrom(text: string): string {
  const line = text.trim().split("\n")[0].replace(/\s+/g, " ").trim() || "Nova conversa";
  return line.length > 60 ? `${line.slice(0, 57).trimEnd()}…` : line;
}

export function readAll(userId: string): LocalConversation[] {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    const data: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (c): c is LocalConversation =>
          c && typeof c.id === "string" && typeof c.title === "string" && typeof c.updated_at === "string" && Array.isArray(c.turns)
      )
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  } catch {
    return [];
  }
}

function writeAll(userId: string, list: LocalConversation[]): boolean {
  let items = [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, MAX_CONVERSATIONS);
  // Se o browser ficar sem espaço, larga as conversas mais antigas e tenta de novo.
  for (;;) {
    try {
      localStorage.setItem(storageKey(userId), JSON.stringify(items));
      return true;
    } catch {
      if (!items.length) return false;
      items = items.slice(0, -1);
    }
  }
}

export function getLocal(userId: string, id: string): LocalConversation | null {
  return readAll(userId).find((c) => c.id === id) ?? null;
}

/** Grava (ou cria) uma conversa com as mensagens indicadas. */
export function saveLocal(userId: string, id: string, turns: LocalTurn[]): LocalConversation | null {
  const clean = turns.filter((t) => t.content.trim()).slice(-MAX_TURNS);
  if (!clean.length) return null;
  const list = readAll(userId);
  const existing = list.find((c) => c.id === id);
  const conv: LocalConversation = {
    id,
    title: existing?.title ?? titleFrom(clean.find((t) => t.role === "user")?.content ?? ""),
    updated_at: new Date().toISOString(),
    turns: clean,
  };
  return writeAll(userId, [conv, ...list.filter((c) => c.id !== id)]) ? conv : null;
}

export function renameLocal(userId: string, id: string, title: string): boolean {
  const list = readAll(userId);
  const conv = list.find((c) => c.id === id);
  if (!conv) return false;
  conv.title = title.trim().replace(/\s+/g, " ").slice(0, 120) || conv.title;
  return writeAll(userId, list);
}

export function deleteLocal(userId: string, id: string): boolean {
  const list = readAll(userId);
  return writeAll(userId, list.filter((c) => c.id !== id));
}
