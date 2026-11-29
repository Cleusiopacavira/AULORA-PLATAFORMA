"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addCards, saveDeck } from "@/app/dashboard/review/actions";
import { saveAssessment, saveEvent, saveTask } from "@/app/dashboard/actions";
import { luandaToIso } from "@/lib/ai/plan";
import type { KambaCard, KambaDate } from "@/lib/kamba/result";

/* Ações do Kamba. Tudo com a sessão do estudante (o RLS confirma que a nota é dele). */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });
const NOT_AUTHED = fail("Precisas de ter sessão iniciada. No modo de pré-visualização nada é gravado.");
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

async function loadNote(id: string) {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase.from("kamba_notes").select("id, title, subject_id, cards, dates, share_code").eq("id", id).maybeSingle();
  return data ? { supabase, note: data as { id: string; title: string; subject_id: string | null; cards: KambaCard[]; dates: KambaDate[]; share_code: string | null } } : null;
}

/** Guarda os cartões escolhidos num baralho da Revisão (cria um novo se `deckId` for null). */
export async function kambaSaveCards(noteId: string, indexes: number[], deckId: string | null): Promise<Result<{ deckId: string; added: number }>> {
  const ctx = await loadNote(noteId);
  if (!ctx) return NOT_AUTHED;
  const chosen = ctx.note.cards.filter((_, i) => indexes.includes(i));
  if (!chosen.length) return fail("Escolhe pelo menos um cartão.");
  let target = deckId;
  if (!target) {
    const d = await saveDeck({ title: ctx.note.title.slice(0, 120), description: "Criado pelo Kamba", subject_id: ctx.note.subject_id });
    if (!d.ok) return d;
    target = d.id;
  } else if (!isUuid(target)) return fail("Baralho inválido.");
  const r = await addCards(target, chosen);
  return r.ok ? { ok: true, deckId: target, added: r.added } : r;
}

/** Põe uma data detetada na agenda: teste → Disciplinas, trabalho → Tarefas, outro → Planner. */
export async function kambaAddDate(noteId: string, index: number, subjectId: string | null): Promise<Result> {
  const ctx = await loadNote(noteId);
  if (!ctx) return NOT_AUTHED;
  const d = ctx.note.dates[index];
  if (!d) return fail("Data não encontrada.");
  const subject = subjectId ?? ctx.note.subject_id;

  if (d.kind === "test") {
    if (!subject) return fail("Escolhe a disciplina deste teste.");
    return saveAssessment({ subject_id: subject, title: d.title.slice(0, 120), assessment_type: /exame/i.test(d.title) ? "exam" : "test", assessment_date: d.date, weight: 1, max_score: 20 });
  }
  if (d.kind === "task") {
    return saveTask({ title: d.title, subject_id: subject, due_date: luandaToIso(d.date, d.time ?? "23:59"), priority: "medium", status: "pending", description: "Detetado pelo Kamba" });
  }
  const start = luandaToIso(d.date, d.time ?? "08:00");
  return saveEvent({ title: d.title, subject_id: subject, event_type: "other", start_at: start, end_at: new Date(Date.parse(start) + 3_600_000).toISOString(), description: "Detetado pelo Kamba" });
}

/** Liga a partilha e devolve o código do link público. */
export async function kambaShare(noteId: string): Promise<Result<{ code: string }>> {
  const ctx = await loadNote(noteId);
  if (!ctx) return NOT_AUTHED;
  if (ctx.note.share_code) return { ok: true, code: ctx.note.share_code };
  const code = randomBytes(9).toString("base64url"); // 12 caracteres
  const { error } = await ctx.supabase.from("kamba_notes").update({ share_code: code, shared_at: new Date().toISOString() }).eq("id", noteId);
  if (error) return fail("Não foi possível criar o link.");
  refresh();
  return { ok: true, code };
}

export async function kambaUnshare(noteId: string): Promise<Result> {
  const ctx = await loadNote(noteId);
  if (!ctx) return NOT_AUTHED;
  const { error } = await ctx.supabase.from("kamba_notes").update({ share_code: null, shared_at: null }).eq("id", noteId);
  if (error) return fail("Não foi possível desligar a partilha.");
  refresh();
  return { ok: true };
}

export async function kambaSetSubject(noteId: string, subjectId: string | null): Promise<Result> {
  const ctx = await loadNote(noteId);
  if (!ctx) return NOT_AUTHED;
  if (subjectId && !isUuid(subjectId)) return fail("Disciplina inválida.");
  const { error } = await ctx.supabase.from("kamba_notes").update({ subject_id: subjectId }).eq("id", noteId);
  if (error) return fail("Não foi possível guardar.");
  refresh();
  return { ok: true };
}

export async function kambaDelete(noteId: string): Promise<Result> {
  const ctx = await loadNote(noteId);
  if (!ctx) return NOT_AUTHED;
  const { error } = await ctx.supabase.from("kamba_notes").delete().eq("id", noteId);
  if (error) return fail("Não foi possível apagar.");
  refresh();
  return { ok: true };
}
