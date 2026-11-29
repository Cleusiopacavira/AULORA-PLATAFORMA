/* Tipos e rótulos do painel de administração (partilhados por servidor e cliente). */

export type AdminRole = "admin" | "super_admin";

export type AdminStats = {
  users_total: number;
  users_confirmed: number;
  users_new_7d: number;
  users_new_30d: number;
  users_active_7d: number;
  users_active_30d: number;
  users_suspended: number;
  admins: number;
  subjects: number;
  tasks: number;
  tasks_completed: number;
  events: number;
  assessments: number;
  grades: number;
  ai_conversations: number | null;
  ai_messages: number | null;
};

export type SignupDay = { day: string; signups: number };

export type AdminUserRow = {
  id: string;
  email: string;
  full_name: string | null;
  institution: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  role: AdminRole | null;
  suspended: boolean;
  total_count: number;
};

export type AdminUserDetail = {
  id: string;
  email: string;
  full_name: string | null;
  institution: string | null;
  education_level: string | null;
  country: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  role: AdminRole | null;
  suspended: boolean;
  suspension_reason: string | null;
  suspended_at: string | null;
  counts: {
    subjects: number;
    tasks: number;
    tasks_completed: number;
    events: number;
    assessments: number;
    ai_conversations: number | null;
  };
};

export type AuditRow = {
  id: number;
  actor_email: string | null;
  action: string;
  target_email: string | null;
  details: Record<string, unknown>;
  created_at: string;
  total_count: number;
};

export type Announcement = {
  id: string;
  title: string;
  body: string;
  level: "info" | "warning" | "success";
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

export const ROLE_LABEL: Record<AdminRole, string> = { admin: "Admin", super_admin: "Super admin" };

export const USER_FILTERS = {
  all: "Todos",
  confirmed: "Confirmados",
  unconfirmed: "Por confirmar",
  active7: "Ativos (7 dias)",
  suspended: "Suspensos",
  admins: "Admins",
} as const;
export type UserFilter = keyof typeof USER_FILTERS;

export const AUDIT_LABEL: Record<string, string> = {
  "user.suspend": "Suspendeu a conta",
  "user.unsuspend": "Reativou a conta",
  "user.role": "Alterou o papel",
  "user.delete": "Apagou a conta",
  "user.resend_confirmation": "Reenviou a confirmação",
  "user.password_reset": "Enviou reposição de palavra-passe",
  "announcement.create": "Criou um anúncio",
  "announcement.update": "Editou um anúncio",
  "announcement.delete": "Apagou um anúncio",
  "ticket.update": "Atualizou um pedido de suporte",
  "settings.update": "Alterou as definições",
  "users.export": "Exportou a lista de utilizadores",
};

export const ANNOUNCEMENT_LEVEL = { info: "Informação", warning: "Aviso", success: "Novidade" } as const;

export type DayCount = { day: string; value: number };

export type ActivationFunnel = {
  registered: number;
  confirmed: number;
  with_subject: number;
  with_task: number;
  with_event: number;
  used_ai: number | null;
};

export type InstitutionCount = { institution: string; users: number };

export type TicketStatus = "open" | "in_progress" | "resolved";
export type TicketCategory = "ajuda" | "erro" | "sugestao" | "conta" | "outro";

export type AdminTicket = {
  id: string;
  user_id: string;
  user_email: string;
  user_name: string | null;
  category: TicketCategory;
  subject: string;
  message: string;
  status: TicketStatus;
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
  total_count: number;
};

export type TicketCounts = Record<TicketStatus, number>;

export type AdminNote = { id: string; author_email: string | null; body: string; created_at: string };

export const TICKET_STATUS: Record<TicketStatus, string> = { open: "Novo", in_progress: "Em análise", resolved: "Resolvido" };
export const TICKET_CATEGORY: Record<TicketCategory, string> = {
  ajuda: "Ajuda",
  erro: "Erro",
  sugestao: "Sugestão",
  conta: "Conta",
  outro: "Outro",
};
