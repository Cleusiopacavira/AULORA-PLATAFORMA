import "server-only";
import { createClient } from "@/lib/supabase/server";
import { studyStreak } from "./srs";

/* Leituras da Revisão. Passam todas pelo RLS (cada estudante só vê o seu). */

export type Deck = {
  id: string;
  title: string;
  description: string | null;
  subject_id: string | null;
  created_at: string;
};

export type DeckSummary = Deck & { total: number; due: number; fresh: number };

export type ReviewCard = {
  id: string;
  deck_id: string;
  front: string;
  back: string;
  ease: number;
  interval_days: number;
  reps: number;
  lapses: number;
  due_at: string;
  last_reviewed_at: string | null;
};

export type ReviewStats = { dueNow: number; reviewedToday: number; streak: number; totalCards: number };

const CARD_COLUMNS = "id, deck_id, front, back, ease, interval_days, reps, lapses, due_at, last_reviewed_at";

/** Devolve null se as tabelas ainda não existirem (SQL 09 por correr). */
export async function getDecksWithCounts(now: Date): Promise<DeckSummary[] | null> {
  const supabase = await createClient();
  const [decks, cards] = await Promise.all([
    supabase.from("review_decks").select("id, title, description, subject_id, created_at").order("created_at", { ascending: false }),
    supabase.from("review_cards").select("deck_id, due_at, reps").limit(20_000),
  ]);
  if (decks.error || cards.error) return null;
  const nowIso = now.toISOString();
  const counts = new Map<string, { total: number; due: number; fresh: number }>();
  for (const c of cards.data ?? []) {
    const k = counts.get(c.deck_id) ?? { total: 0, due: 0, fresh: 0 };
    k.total++;
    if (c.due_at <= nowIso) k.due++;
    if (c.reps === 0) k.fresh++;
    counts.set(c.deck_id, k);
  }
  return (decks.data ?? []).map((d) => ({ ...d, ...(counts.get(d.id) ?? { total: 0, due: 0, fresh: 0 }) }));
}

export async function getDeck(id: string): Promise<Deck | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("review_decks").select("id, title, description, subject_id, created_at").eq("id", id).maybeSingle();
  return data ?? null;
}

export async function getDeckCards(deckId: string): Promise<ReviewCard[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("review_cards").select(CARD_COLUMNS).eq("deck_id", deckId).order("created_at", { ascending: true }).limit(1000);
  return ((data ?? []) as ReviewCard[]).map((c) => ({ ...c, ease: Number(c.ease) }));
}

/** Cartões para rever agora (de um baralho ou de todos), mais antigos primeiro. */
export async function getDueCards(now: Date, deckId?: string, limit = 100): Promise<ReviewCard[]> {
  const supabase = await createClient();
  let q = supabase.from("review_cards").select(CARD_COLUMNS).lte("due_at", now.toISOString()).order("due_at").limit(limit);
  if (deckId) q = q.eq("deck_id", deckId);
  const { data } = await q;
  return ((data ?? []) as ReviewCard[]).map((c) => ({ ...c, ease: Number(c.ease) }));
}

export async function getReviewStats(now: Date): Promise<ReviewStats | null> {
  const supabase = await createClient();
  const since = new Date(now.getTime() - 400 * 86_400_000).toISOString();
  const [due, total, log] = await Promise.all([
    supabase.from("review_cards").select("id", { count: "exact", head: true }).lte("due_at", now.toISOString()),
    supabase.from("review_cards").select("id", { count: "exact", head: true }),
    supabase.from("review_log").select("reviewed_at").gte("reviewed_at", since).order("reviewed_at", { ascending: false }).limit(5000),
  ]);
  if (due.error || total.error || log.error) return null;
  const luandaKey = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString().slice(0, 10);
  const days = (log.data ?? []).map((r) => luandaKey(r.reviewed_at));
  const today = luandaKey(now.toISOString());
  return {
    dueNow: due.count ?? 0,
    totalCards: total.count ?? 0,
    reviewedToday: days.filter((d) => d === today).length,
    streak: studyStreak(days, now),
  };
}

/** Número de cartões para rever agora (0 se o módulo ainda não estiver ativo). */
export async function getDueCount(now: Date): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase.from("review_cards").select("id", { count: "exact", head: true }).lte("due_at", now.toISOString());
  return error ? 0 : (count ?? 0);
}
