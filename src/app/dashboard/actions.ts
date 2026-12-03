"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  ASSESSMENT_TYPES,
  EVENT_TYPES,
  SUBJECT_COLORS,
  TASK_PRIORITY,
  TASK_STATUS,
  isKeyOf,
} from "@/lib/academic/constants";
import { dayKey } from "@/lib/academic/format";
import { validateAssessmentNumbers } from "@/lib/academic/validate";
import { PLAN_LIMITS, luandaToIso, sanitizePlanItems, type PlanItem } from "@/lib/ai/plan";

/*
 * Server Actions dos módulos. Podem ser chamadas por POST direto, por isso cada uma:
 *  1) confirma o utilizador no servidor (getUser),
 *  2) valida e limita todos os campos,
 *  3) grava sempre com user_id do utilizador autenticado (o RLS confirma de novo),
 *  4) verifica que a disciplina/avaliação referida pertence ao utilizador.
 */

export type ActionResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });

async function authed() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  // Conta suspensa não grava nada (mesmo com uma sessão aberta antes da suspensão).
  const { data: suspension } = await supabase.rpc("my_suspension");
  if (typeof suspension === "string") return null;
  return { supabase, userId: data.user.id };
}

const NOT_AUTHED = fail(
  "Precisas de ter sessão iniciada para guardar. No modo de pré-visualização nada é gravado."
);
const GENERIC = "Não foi possível guardar. Tenta novamente.";
// Um update com um id que não é do utilizador afeta 0 linhas sem erro: trata-se como "não encontrado".
const NOT_FOUND = "Este registo não existe ou não é teu.";

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim().replace(/\s+/g, " ");
  return v ? v.slice(0, max) : null;
}

function longText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v ? v.slice(0, max) : null;
}

function isoOrNull(value: unknown): string | null | undefined {
  if (value === null || value === "" || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const d = new Date(value);
  return isNaN(d.getTime()) ? undefined : d.toISOString();
}

function uuidOrNull(value: unknown): string | null | undefined {
  if (value === null || value === "" || value === undefined) return null;
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value) ? value : undefined;
}

async function ownsSubject(ctx: NonNullable<Awaited<ReturnType<typeof authed>>>, id: string | null) {
  if (!id) return true;
  const { data } = await ctx.supabase.from("subjects").select("id").eq("id", id).eq("user_id", ctx.userId).maybeSingle();
  return Boolean(data);
}

/* ======================= DISCIPLINAS ======================= */

export type SubjectInput = { id?: string; name: string; color: string; teacher_name?: string };

export async function saveSubject(input: SubjectInput): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;

  const name = text(input.name, 120);
  if (!name) return fail("Indica o nome da disciplina.");
  const color = (SUBJECT_COLORS as readonly string[]).includes(input.color) ? input.color : SUBJECT_COLORS[0];
  const row = { name, color, teacher_name: text(input.teacher_name, 120) };

  const id = uuidOrNull(input.id);
  if (id === undefined) return fail(GENERIC);

  const { data: changed, error } = id
    ? await ctx.supabase.from("subjects").update(row).eq("id", id).eq("user_id", ctx.userId).select("id")
    : await ctx.supabase.from("subjects").insert({ ...row, user_id: ctx.userId }).select("id");
  if (!error && !changed?.length) return fail(NOT_FOUND);

  if (error) return fail(GENERIC);
  refresh();
  return { ok: true };
}

export async function deleteSubject(id: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!uuidOrNull(id)) return fail(GENERIC);

  // Avaliações e notas são apagadas em cascata; tarefas e eventos ficam sem disciplina.
  const { error } = await ctx.supabase.from("subjects").delete().eq("id", id).eq("user_id", ctx.userId);
  if (error) return fail("Não foi possível apagar a disciplina.");
  refresh();
  return { ok: true };
}

/* ======================= TAREFAS ======================= */

export type TaskInput = {
  id?: string;
  title: string;
  description?: string;
  subject_id?: string | null;
  due_date?: string | null;
  priority: string;
  status: string;
};

export async function saveTask(input: TaskInput): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;

  const title = text(input.title, 200);
  if (!title) return fail("Indica o título da tarefa.");
  if (!isKeyOf(TASK_PRIORITY, input.priority)) return fail("Prioridade inválida.");
  if (!isKeyOf(TASK_STATUS, input.status)) return fail("Estado inválido.");

  const subjectId = uuidOrNull(input.subject_id);
  const dueDate = isoOrNull(input.due_date);
  if (subjectId === undefined || dueDate === undefined) return fail(GENERIC);
  if (!(await ownsSubject(ctx, subjectId))) return fail("Disciplina inválida.");

  const row = {
    title,
    description: longText(input.description, 2000),
    subject_id: subjectId,
    due_date: dueDate,
    priority: input.priority,
    status: input.status,
    completed_at: input.status === "completed" ? new Date().toISOString() : null,
  };

  const id = uuidOrNull(input.id);
  if (id === undefined) return fail(GENERIC);

  // Ao editar uma tarefa que já estava concluída, mantém a data original de conclusão.
  if (id && input.status === "completed") {
    const { data: current } = await ctx.supabase
      .from("tasks")
      .select("completed_at")
      .eq("id", id)
      .eq("user_id", ctx.userId)
      .maybeSingle();
    if (current?.completed_at) row.completed_at = current.completed_at;
  }

  const { data: changed, error } = id
    ? await ctx.supabase.from("tasks").update(row).eq("id", id).eq("user_id", ctx.userId).select("id")
    : await ctx.supabase.from("tasks").insert({ ...row, user_id: ctx.userId }).select("id");
  if (!error && !changed?.length) return fail(NOT_FOUND);

  if (error) return fail(GENERIC);
  refresh();
  return { ok: true };
}

export async function setTaskCompleted(id: string, completed: boolean): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!uuidOrNull(id)) return fail(GENERIC);

  const { error } = await ctx.supabase
    .from("tasks")
    .update({
      status: completed ? "completed" : "pending",
      completed_at: completed ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .eq("user_id", ctx.userId);

  if (error) return fail(GENERIC);
  refresh();
  return { ok: true };
}

export async function deleteTask(id: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!uuidOrNull(id)) return fail(GENERIC);

  const { error } = await ctx.supabase.from("tasks").delete().eq("id", id).eq("user_id", ctx.userId);
  if (error) return fail("Não foi possível apagar a tarefa.");
  refresh();
  return { ok: true };
}

/* ======================= EVENTOS (PLANNER) ======================= */

export type EventInput = {
  id?: string;
  title: string;
  description?: string;
  subject_id?: string | null;
  event_type: string;
  start_at: string;
  end_at?: string | null;
  location?: string;
};

export async function saveEvent(input: EventInput): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;

  const title = text(input.title, 200);
  if (!title) return fail("Indica o título do evento.");
  if (!isKeyOf(EVENT_TYPES, input.event_type)) return fail("Tipo de evento inválido.");

  const startAt = isoOrNull(input.start_at);
  const endAt = isoOrNull(input.end_at);
  if (!startAt) return fail("Indica a data e a hora de início.");
  if (endAt === undefined) return fail("Hora de fim inválida.");
  if (endAt && new Date(endAt) <= new Date(startAt)) return fail("O fim tem de ser depois do início.");

  const subjectId = uuidOrNull(input.subject_id);
  if (subjectId === undefined) return fail(GENERIC);
  if (!(await ownsSubject(ctx, subjectId))) return fail("Disciplina inválida.");

  const row = {
    title,
    description: longText(input.description, 2000),
    subject_id: subjectId,
    event_type: input.event_type,
    start_at: startAt,
    end_at: endAt,
    location: text(input.location, 160),
  };

  const id = uuidOrNull(input.id);
  if (id === undefined) return fail(GENERIC);

  const { data: changed, error } = id
    ? await ctx.supabase.from("events").update(row).eq("id", id).eq("user_id", ctx.userId).select("id")
    : await ctx.supabase.from("events").insert({ ...row, user_id: ctx.userId }).select("id");
  if (!error && !changed?.length) return fail(NOT_FOUND);

  if (error) return fail(GENERIC);
  refresh();
  return { ok: true };
}

export async function deleteEvent(id: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!uuidOrNull(id)) return fail(GENERIC);

  const { error } = await ctx.supabase.from("events").delete().eq("id", id).eq("user_id", ctx.userId);
  if (error) return fail("Não foi possível apagar o evento.");
  refresh();
  return { ok: true };
}

/** Adiciona ao Planner, como sessões de estudo, as sessões de um plano criado pela AULORA AI. */
export async function addPlanToPlanner(input: PlanItem[]): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!Array.isArray(input) || !input.length) return fail("Escolhe pelo menos uma sessão.");
  if (input.length > PLAN_LIMITS.maxItems) return fail(`No máximo ${PLAN_LIMITS.maxItems} sessões de cada vez.`);

  const { data: subjects } = await ctx.supabase.from("subjects").select("id").eq("user_id", ctx.userId);
  const subjectIds = new Set((subjects ?? []).map((s) => s.id as string));

  // Revalida tudo no servidor (o browser pode enviar qualquer coisa).
  const items = sanitizePlanItems(input, dayKey(new Date()), subjectIds);
  if (items.length !== input.length) {
    return fail("Há sessões com dados inválidos ou no passado. Corrige a data e as horas e tenta novamente.");
  }

  const rows = items.map((item) => ({
    user_id: ctx.userId,
    title: item.title,
    description: item.description,
    subject_id: item.subject_id,
    event_type: "study",
    start_at: luandaToIso(item.date, item.start),
    end_at: luandaToIso(item.date, item.end),
    location: null,
  }));

  const { error } = await ctx.supabase.from("events").insert(rows);
  if (error) return fail("Não foi possível adicionar ao Planner. Tenta novamente.");
  refresh();
  return { ok: true };
}

/* ======================= AVALIAÇÕES E NOTAS ======================= */

export type AssessmentInput = {
  id?: string;
  subject_id: string;
  title: string;
  assessment_type: string;
  assessment_date?: string | null; // AAAA-MM-DD
  weight: number;
  /** Nota obtida; null/undefined = ainda sem nota (apaga a existente). */
  score?: number | null;
  max_score: number;
  feedback?: string;
};

export async function saveAssessment(input: AssessmentInput): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;

  const title = text(input.title, 120);
  if (!title) return fail("Indica o nome da avaliação.");
  if (!isKeyOf(ASSESSMENT_TYPES, input.assessment_type)) return fail("Tipo de avaliação inválido.");

  const subjectId = uuidOrNull(input.subject_id);
  if (!subjectId || !(await ownsSubject(ctx, subjectId))) return fail("Escolhe uma disciplina válida.");

  // Números validados no servidor (peso, nota máxima, nota): ver src/lib/academic/validate.ts
  const numbers = validateAssessmentNumbers(input);
  if (!numbers.ok) return fail(numbers.error);
  const { weight, maxScore, score } = numbers;

  const date =
    typeof input.assessment_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.assessment_date)
      ? input.assessment_date
      : null;


  const id = uuidOrNull(input.id);
  if (id === undefined) return fail(GENERIC);

  const row = { subject_id: subjectId, title, assessment_type: input.assessment_type, assessment_date: date, weight };

  let assessmentId = id;
  if (id) {
    // Só continua (e mexe nas notas) se a avaliação for mesmo do utilizador.
    const { data: changed, error } = await ctx.supabase
      .from("assessments")
      .update(row)
      .eq("id", id)
      .eq("user_id", ctx.userId)
      .select("id");
    if (error) return fail(GENERIC);
    if (!changed?.length) return fail(NOT_FOUND);
  } else {
    const { data, error } = await ctx.supabase
      .from("assessments")
      .insert({ ...row, user_id: ctx.userId })
      .select("id")
      .single();
    if (error || !data) return fail(GENERIC);
    assessmentId = data.id;
  }

  // Uma nota por avaliação: substitui a existente (ou remove, se ficou vazia).
  const { error: delError } = await ctx.supabase
    .from("grades")
    .delete()
    .eq("assessment_id", assessmentId!)
    .eq("user_id", ctx.userId);
  if (delError) return fail(GENERIC);

  if (score !== null) {
    const { error } = await ctx.supabase.from("grades").insert({
      user_id: ctx.userId,
      assessment_id: assessmentId,
      score,
      max_score: maxScore,
      feedback: longText(input.feedback, 1000),
    });
    if (error) return fail(GENERIC);
  }

  refresh();
  return { ok: true };
}

export async function deleteAssessment(id: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!uuidOrNull(id)) return fail(GENERIC);

  const { error } = await ctx.supabase.from("assessments").delete().eq("id", id).eq("user_id", ctx.userId);
  if (error) return fail("Não foi possível apagar a avaliação.");
  refresh();
  return { ok: true };
}

/* ======================= ATIVIDADE ======================= */

/**
 * Marca o dia de hoje como dia ativo (estatísticas de retenção do painel de admin).
 * Chamado pelo browser uma vez por dia e quando a app volta a ficar visível — conta também quem
 * mantém o separador ou a app aberta durante dias. Repetir no mesmo dia não faz nada.
 */
export async function pingActivity(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false };
  const { error } = await supabase.rpc("touch_activity");
  if (error && !["PGRST202", "42883"].includes(error.code ?? "")) console.error("[AULORA] touch_activity:", error.message);
  return { ok: !error };
}
