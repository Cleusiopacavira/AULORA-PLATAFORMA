/* Tipos e rótulos do painel de administração (partilhados por servidor e cliente). */

export type AdminRole = "admin" | "super_admin" | "support";

/** Áreas do painel. O super admin tem todas; um admin tem as que o super admin atribuir; o suporte só "support". */
export type AdminArea = "analytics" | "users" | "modules" | "ai" | "support" | "announcements" | "audit" | "security";
export const ADMIN_AREAS: AdminArea[] = ["analytics", "users", "modules", "ai", "support", "announcements", "audit", "security"];
export const AREA_LABEL: Record<AdminArea, string> = {
  analytics: "Visão geral e retenção",
  users: "Utilizadores",
  modules: "Módulos",
  ai: "Saúde da AI",
  support: "Suporte",
  announcements: "Anúncios",
  audit: "Auditoria",
  security: "Segurança (consulta)",
};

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
  /** Instituição do público-alvo (null = todos). SQL 18. */
  audience_institution?: string | null;
};

export const ROLE_LABEL: Record<AdminRole, string> = { admin: "Admin", super_admin: "Super admin", support: "Suporte" };
export const ROLE_TEXT: Record<AdminRole, string> = {
  super_admin: "Autoridade máxima: todas as áreas, papéis, permissões, definições e segurança.",
  admin: "Acede às áreas que o super admin lhe atribuir.",
  support: "Só atendimento: pedidos de suporte.",
};

export const USER_FILTERS = {
  all: "Todos",
  confirmed: "Confirmados",
  unconfirmed: "Por confirmar",
  active7: "Ativos (7 dias)",
  inactive30: "Sem atividade (30 dias)",
  suspended: "Suspensos",
  admins: "Equipa",
} as const;

export const USER_SORTS = {
  created_desc: "Mais recentes",
  created_asc: "Mais antigos",
  last_active: "Última atividade",
  name: "Nome (A–Z)",
  email: "Email (A–Z)",
} as const;
export type UserSort = keyof typeof USER_SORTS;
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
  "user.profile": "Editou o perfil",
  "admin.permissions": "Alterou as permissões",
  "admin.login": "Entrou no painel",
  "security.sessions_revoked": "Terminou as sessões",
  "security.recovery": "Recuperação de super admin",
  "push.broadcast": "Enviou notificação a todos",
  "kamba.unshare": "Retirou uma explicação partilhada",
  "note.add": "Adicionou uma nota interna",
  "note.delete": "Apagou uma nota interna",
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

export type TicketPriority = "low" | "normal" | "high" | "urgent";
export const TICKET_PRIORITY: Record<TicketPriority, string> = { urgent: "Urgente", high: "Alta", normal: "Normal", low: "Baixa" };

export type AdminTicket2 = AdminTicket & {
  priority: TicketPriority;
  assigned_to: string | null;
  assignee_email: string | null;
  updated_at: string;
  events: number;
};
export type TicketEvent = { id: number; actor_email: string | null; kind: "reply" | "status" | "priority" | "assign" | "note"; body: string | null; meta: Record<string, unknown>; created_at: string };

export type AdminNote = { id: string; author_email: string | null; body: string; created_at: string };

export const TICKET_STATUS: Record<TicketStatus, string> = { open: "Novo", in_progress: "Em análise", resolved: "Resolvido" };
export const TICKET_CATEGORY: Record<TicketCategory, string> = {
  ajuda: "Ajuda",
  erro: "Erro",
  sugestao: "Sugestão",
  conta: "Conta",
  outro: "Outro",
};
