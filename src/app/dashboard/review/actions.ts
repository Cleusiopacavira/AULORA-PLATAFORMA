"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { REVIEW_LIMITS, sanitizeCards, type CardDraft } from "@/lib/review/cards";
import { schedule, type Rating } from "@/lib/review/srs";

/*
 * Server Actions da Revisão. Cada uma confirma a sessão, valida os campos e grava com o
 * user_id da sessão; o RLS volta a verificar que o baralho e a disciplina são do estudante.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });
const NOT_AUTHED = fail("Precisas de ter sessão iniciada. No modo de pré-visualização nada é gravado.");
const GENERIC = "Não foi possível guardar. Tenta novamente.";
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function authed() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: suspension } = await supabase.rpc("my_suspension");
  if (typeof suspension === "string") return null;
  return { supabase, userId: data.user.id };
}

/* ---------------- baralhos ---------------- */

export async function saveDeck(input: { id?: string; title: string; description?: string; subject_id?: string | null }): Promise<Result<{ id: string }>> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const title = text(input.title, REVIEW_LIMITS.deckTitleMax);
  if (!title) return fail("Dá um nome ao baralho.");
  const subjectId = input.subject_id ? (isUuid(input.subject_id) ? input.subject_id : undefined) : null;
  if (subjectId === undefined) return fail("Disciplina inválida.");
  const row = { title, description: text(input.description, 500) || null, subject_id: subjectId };

  if (input.id) {
    if (!isUuid(input.id)) return fail(GENERIC);
    const { data, error } = await ctx.supabase.from("review_decks").update(row).eq("id", input.id).eq("user_id", ctx.userId).select("id");
    if (error || !data?.length) return fail(error ? GENERIC : "Este baralho não existe ou não é teu.");
    refresh();
    return { ok: true, id: input.id };
  }

  const { count } = await ctx.supabase.from("review_decks").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= REVIEW_LIMITS.decksPerUser) return fail(`Podes ter no máximo ${REVIEW_LIMITS.decksPerUser} baralhos.`);
  const { data, error } = await ctx.supabase.from("review_decks").insert({ ...row, user_id: ctx.userId }).select("id").single();
  if (error || !data) return fail(GENERIC);
  refresh();
  return { ok: true, id: data.id as string };
}

export async function deleteDeck(id: string): Promise<Result> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(id)) return fail(GENERIC);
  const { error } = await ctx.supabase.from("review_decks").delete().eq("id", id).eq("user_id", ctx.userId);
  if (error) return fail("Não foi possível apagar o baralho.");
  refresh();
  return { ok: true };
}

/* ---------------- cartões ---------------- */

async function deckRoom(ctx: NonNullable<Awaited<ReturnType<typeof authed>>>, deckId: string) {
  const { count, error } = await ctx.supabase.from("review_cards").select("id", { count: "exact", head: true }).eq("deck_id", deckId);
  return error ? 0 : REVIEW_LIMITS.cardsPerDeck - (count ?? 0);
}

export async function saveCard(input: { id?: string; deckId: string; front: string; back: string }): Promise<Result> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const front = text(input.front, REVIEW_LIMITS.frontMax);
  const back = text(input.back, REVIEW_LIMITS.backMax);
  if (!front || !back) return fail("Preenche a pergunta e a resposta.");
  if (!isUuid(input.deckId)) return fail(GENERIC);

  if (input.id) {
    if (!isUuid(input.id)) return fail(GENERIC);
    const { data, error } = await ctx.supabase.from("review_cards").update({ front, back }).eq("id", input.id).eq("user_id", ctx.userId).select("id");
    if (error || !data?.length) return fail(error ? GENERIC : "Este cartão não existe ou não é teu.");
  } else {
    if ((await deckRoom(ctx, input.deckId)) <= 0) return fail(`Um baralho pode ter no máximo ${REVIEW_LIMITS.cardsPerDeck} cartões.`);
    const { error } = await ctx.supabase.from("review_cards").insert({ user_id: ctx.userId, deck_id: input.deckId, front, back });
    if (error) return fail(GENERIC);
  }
  refresh();
  return { ok: true };
}

/** Guarda vários cartões de uma vez (ex.: os que a IA propôs e o estudante aprovou). */
export async function addCards(deckId: string, cards: CardDraft[]): Promise<Result<{ added: number }>> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(deckId)) return fail(GENERIC);
  const clean = sanitizeCards({ cards: Array.isArray(cards) ? cards.slice(0, REVIEW_LIMITS.addBatchMax) : [] }, REVIEW_LIMITS.addBatchMax);
  if (!clean.length) return fail("Escolhe pelo menos um cartão.");
  const room = await deckRoom(ctx, deckId);
  if (room <= 0) return fail(`Um baralho pode ter no máximo ${REVIEW_LIMITS.cardsPerDeck} cartões.`);
  const rows = clean.slice(0, room).map((c) => ({ user_id: ctx.userId, deck_id: deckId, front: c.front, back: c.back }));
  const { error } = await ctx.supabase.from("review_cards").insert(rows);
  if (error) return fail("Não foi possível guardar os cartões. Tenta novamente.");
  refresh();
  return { ok: true, added: rows.length };
}

export async function deleteCard(id: string): Promise<Result> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(id)) return fail(GENERIC);
  const { error } = await ctx.supabase.from("review_cards").delete().eq("id", id).eq("user_id", ctx.userId);
  if (error) return fail("Não foi possível apagar o cartão.");
  refresh();
  return { ok: true };
}

/* ---------------- sessão de estudo ---------------- */

/** Regista uma resposta e agenda a próxima revisão (calculado no servidor). */
export async function reviewCard(cardId: string, rating: number): Promise<Result<{ due_at: string; interval_days: number }>> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(cardId) || ![1, 2, 3, 4].includes(rating)) return fail(GENERIC);

  const { data: card } = await ctx.supabase
    .from("review_cards")
    .select("id, ease, interval_days, reps, lapses, review_decks(subject_id)")
    .eq("id", cardId)
    .maybeSingle();
  if (!card) return fail("Este cartão já não existe.");

  const now = new Date();
  // Próximo teste/exame da disciplina do baralho (fuso de Luanda).
  let nextTestKey: string | null = null;
  const subjectId = (card.review_decks as { subject_id?: string | null } | null)?.subject_id;
  if (subjectId) {
    const todayKey = new Date(now.getTime() + 3_600_000).toISOString().slice(0, 10);
    const { data: next } = await ctx.supabase
      .from("assessments")
      .select("assessment_date")
      .eq("subject_id", subjectId)
      .gt("assessment_date", todayKey)
      .order("assessment_date")
      .limit(1)
      .maybeSingle();
    nextTestKey = (next?.assessment_date as string | undefined) ?? null;
  }

  const s = schedule(
    { ease: Number(card.ease), interval_days: card.interval_days, reps: card.reps, lapses: card.lapses },
    rating as Rating,
    now,
    nextTestKey
  );
  const { error } = await ctx.supabase
    .from("review_cards")
    .update({ ...s, last_reviewed_at: now.toISOString() })
    .eq("id", cardId)
    .eq("user_id", ctx.userId);
  if (error) return fail("Não foi possível guardar a resposta.");
  await ctx.supabase.from("review_log").insert({ user_id: ctx.userId, card_id: cardId, rating });
  return { ok: true, due_at: s.due_at, interval_days: s.interval_days };
}
