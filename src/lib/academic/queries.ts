import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Assessment, CalendarEvent, Subject, Task } from "./constants";

/*
 * Leituras dos módulos. Todas passam pelo RLS do Supabase (auth.uid() = user_id),
 * por isso cada estudante só recebe as suas próprias linhas. Sem sessão devolvem [].
 * Erros são registados no servidor e tratados como lista vazia, para não partir a página.
 */

function logError(scope: string, error: { message: string } | null) {
  if (error) console.error(`[AULORA] ${scope}:`, error.message);
}

export async function getSubjects(): Promise<Subject[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subjects")
    .select("id, name, color, teacher_name, created_at")
    .order("name");
  logError("subjects", error);
  return data ?? [];
}

export async function getTasks(): Promise<Task[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, description, subject_id, priority, status, due_date, completed_at, created_at")
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  logError("tasks", error);
  return (data ?? []) as Task[];
}

/** Tarefas não concluídas com prazo até `untilIso` (inclui atrasadas). */
export async function getOpenTasksDueBefore(untilIso: string, limit = 6): Promise<Task[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, description, subject_id, priority, status, due_date, completed_at, created_at")
    .neq("status", "completed")
    .not("due_date", "is", null)
    .lte("due_date", untilIso)
    .order("due_date", { ascending: true })
    .limit(limit);
  logError("tasks (próximas)", error);
  return (data ?? []) as Task[];
}

/** Eventos que começam no intervalo [fromIso, toIso). */
export async function getEvents(fromIso: string, toIso: string): Promise<CalendarEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select("id, title, description, subject_id, event_type, start_at, end_at, location")
    .gte("start_at", fromIso)
    .lt("start_at", toIso)
    .order("start_at");
  logError("events", error);
  return (data ?? []) as CalendarEvent[];
}

/** Tarefas com prazo no intervalo [fromIso, toIso) — mostradas no planner. */
export async function getTasksDueBetween(fromIso: string, toIso: string): Promise<Task[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, description, subject_id, priority, status, due_date, completed_at, created_at")
    .gte("due_date", fromIso)
    .lt("due_date", toIso)
    .order("due_date");
  logError("tasks (intervalo)", error);
  return (data ?? []) as Task[];
}

type AssessmentRow = {
  id: string;
  subject_id: string;
  title: string;
  assessment_type: string | null;
  assessment_date: string | null;
  weight: number | string | null;
  grades: { id: string; score: number | string; max_score: number | string; feedback: string | null }[];
};

export async function getAssessments(): Promise<Assessment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assessments")
    .select("id, subject_id, title, assessment_type, assessment_date, weight, grades(id, score, max_score, feedback)")
    .order("assessment_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });
  logError("assessments", error);

  return ((data ?? []) as AssessmentRow[]).map((row) => {
    const g = row.grades?.[0];
    return {
      id: row.id,
      subject_id: row.subject_id,
      title: row.title,
      assessment_type: row.assessment_type,
      assessment_date: row.assessment_date,
      weight: Number(row.weight ?? 1),
      grade: g
        ? { id: g.id, score: Number(g.score), max_score: Number(g.max_score), feedback: g.feedback }
        : null,
    };
  });
}

/** Escala de classificação do perfil (por defeito 20). */
export async function getGradingScale(): Promise<number> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return 20;
  const { data } = await supabase
    .from("profiles")
    .select("grading_scale")
    .eq("id", auth.user.id)
    .maybeSingle();
  const scale = Number(data?.grading_scale);
  return scale > 0 ? scale : 20;
}
