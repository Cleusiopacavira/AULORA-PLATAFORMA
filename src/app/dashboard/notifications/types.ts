export type AppNotification = {
  id: string;
  kind: "event" | "assessment" | "task" | "test" | "review" | "announcement";
  title: string;
  body: string;
  url: string;
  fire_at: string;
  read_at: string | null;
};

export type NotificationPrefs = {
  events_enabled: boolean;
  event_minutes: number;
  assessments_enabled: boolean;
  assessment_days: number;
  tasks_enabled: boolean;
  task_hours: number;
  reviews_enabled: boolean;
};

export const DEFAULT_PREFS: NotificationPrefs = {
  events_enabled: true,
  event_minutes: 15,
  assessments_enabled: true,
  assessment_days: 1,
  tasks_enabled: true,
  task_hours: 24,
  reviews_enabled: true,
};

export const PREF_OPTIONS = {
  eventMinutes: [
    { value: 5, label: "5 minutos antes" },
    { value: 10, label: "10 minutos antes" },
    { value: 15, label: "15 minutos antes" },
    { value: 30, label: "30 minutos antes" },
    { value: 60, label: "1 hora antes" },
    { value: 120, label: "2 horas antes" },
    { value: 1440, label: "1 dia antes" },
  ],
  assessmentDays: [
    { value: 0, label: "Só no próprio dia" },
    { value: 1, label: "1 dia antes e no dia" },
    { value: 2, label: "2 dias antes e no dia" },
    { value: 3, label: "3 dias antes e no dia" },
    { value: 7, label: "1 semana antes e no dia" },
  ],
  taskHours: [
    { value: 1, label: "1 hora antes" },
    { value: 3, label: "3 horas antes" },
    { value: 12, label: "12 horas antes" },
    { value: 24, label: "1 dia antes" },
    { value: 48, label: "2 dias antes" },
  ],
} as const;

export const KIND_META: Record<AppNotification["kind"], { label: string; icon: "calendar" | "book" | "tasks" | "bell" | "cards" }> = {
  event: { label: "Planner", icon: "calendar" },
  assessment: { label: "Teste/exame", icon: "book" },
  task: { label: "Tarefa", icon: "tasks" },
  test: { label: "Teste", icon: "bell" },
  review: { label: "Revisão", icon: "cards" },
  announcement: { label: "AULORA", icon: "bell" },
};
