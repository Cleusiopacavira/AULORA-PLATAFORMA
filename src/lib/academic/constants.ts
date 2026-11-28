/**
 * Valores aceites pela base de dados (restrições CHECK do Supabase) e respetivos rótulos.
 * Se a base de dados mudar, atualizar aqui.
 */

export const TZ = "Africa/Luanda";

export const TASK_STATUS = {
  pending: "Pendente",
  in_progress: "Em curso",
  completed: "Concluída",
} as const;
export type TaskStatus = keyof typeof TASK_STATUS;

export const TASK_PRIORITY = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
} as const;
export type TaskPriority = keyof typeof TASK_PRIORITY;

export const EVENT_TYPES = {
  class: "Aula",
  exam: "Exame",
  study: "Estudo",
  meeting: "Reunião",
  other: "Outro",
} as const;
export type EventType = keyof typeof EVENT_TYPES;

/** assessment_type é texto livre na BD; estes são os tipos usados pela interface. */
export const ASSESSMENT_TYPES = {
  test: "Teste",
  exam: "Exame",
  assignment: "Trabalho",
  project: "Projeto",
  oral: "Oral",
  other: "Outro",
} as const;
export type AssessmentType = keyof typeof ASSESSMENT_TYPES;

export const SUBJECT_COLORS = [
  "#2F6BFF",
  "#0B1B3F",
  "#28B8A5",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#EC4899",
  "#64748B",
] as const;

export function isKeyOf<T extends object>(obj: T, key: unknown): key is keyof T {
  return typeof key === "string" && Object.prototype.hasOwnProperty.call(obj, key);
}

/* ---------- Tipos das linhas ---------- */

export type Subject = {
  id: string;
  name: string;
  color: string | null;
  teacher_name: string | null;
  created_at: string | null;
};

export type SubjectRef = Pick<Subject, "id" | "name" | "color">;

export type Task = {
  id: string;
  title: string;
  description: string | null;
  subject_id: string | null;
  priority: TaskPriority | null;
  status: TaskStatus | null;
  due_date: string | null;
  completed_at: string | null;
  created_at: string | null;
};

export type CalendarEvent = {
  id: string;
  title: string;
  description: string | null;
  subject_id: string | null;
  event_type: EventType | null;
  start_at: string;
  end_at: string | null;
  location: string | null;
};

export type Grade = {
  id: string;
  score: number;
  max_score: number;
  feedback: string | null;
};

export type Assessment = {
  id: string;
  subject_id: string;
  title: string;
  assessment_type: string | null;
  assessment_date: string | null;
  weight: number;
  grade: Grade | null;
};
