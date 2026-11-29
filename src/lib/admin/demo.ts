import type { ActivationFunnel, AdminNote, AdminStats, AdminTicket, AdminUserDetail, AdminUserRow, Announcement, AuditRow, DayCount, InstitutionCount, SignupDay, TicketCounts } from "./types";

/*
 * Dados de EXEMPLO, usados só no modo de pré-visualização (desenvolvimento, sem conta),
 * para se poder ver o painel. Nunca aparecem em produção.
 */

const DAY = 86_400_000;
const PATTERN = [2, 4, 3, 6, 5, 1, 2, 7, 9, 6, 4, 8, 3, 5, 10, 12, 7, 6, 9, 11, 4, 3, 8, 13, 9, 7, 12, 15, 10, 8];

export function demoSignups(now: Date): SignupDay[] {
  return PATTERN.map((signups, i) => ({
    day: new Date(now.getTime() - (PATTERN.length - 1 - i) * DAY).toISOString().slice(0, 10),
    signups,
  }));
}

export const DEMO_STATS: AdminStats = {
  users_total: 248,
  users_confirmed: 221,
  users_new_7d: PATTERN.slice(-7).reduce((a, b) => a + b, 0),
  users_new_30d: PATTERN.reduce((a, b) => a + b, 0),
  users_active_7d: 133,
  users_active_30d: 189,
  users_suspended: 2,
  admins: 2,
  subjects: 961,
  tasks: 3184,
  tasks_completed: 2051,
  events: 2240,
  assessments: 1207,
  grades: 845,
  ai_conversations: 612,
  ai_messages: 4378,
};

const NAMES: [string, string, string | null][] = [
  ["Ana Pereira", "ana.pereira", "Universidade Agostinho Neto"],
  ["João Manuel", "joao.manuel", "ISPTEC"],
  ["Maria dos Santos", "maria.santos", "Universidade Católica de Angola"],
  ["Pedro Kiala", "pedro.kiala", null],
  ["Luísa Domingos", "luisa.domingos", "Universidade Agostinho Neto"],
  ["Carlos Mendes", "carlos.mendes", "Universidade Metodista"],
  ["Rita Fernandes", "rita.fernandes", "ISPTEC"],
  ["Nelson Tavares", "nelson.tavares", null],
];

export function demoUsers(now: Date): AdminUserRow[] {
  return NAMES.map(([name, handle, inst], i) => ({
    id: `00000000-0000-4000-8000-00000000000${i + 1}`,
    email: `${handle}@exemplo.ao`,
    full_name: name,
    institution: inst,
    created_at: new Date(now.getTime() - (i * 3 + 1) * DAY).toISOString(),
    last_sign_in_at: i === 3 ? null : new Date(now.getTime() - i * 5 * 3_600_000).toISOString(),
    email_confirmed_at: i === 3 ? null : new Date(now.getTime() - (i * 3 + 1) * DAY).toISOString(),
    role: i === 0 ? "super_admin" : i === 4 ? "admin" : null,
    suspended: i === 6,
    total_count: NAMES.length,
  }));
}

export function demoUserDetail(now: Date, id: string): AdminUserDetail | null {
  const row = demoUsers(now).find((u) => u.id === id);
  if (!row) return null;
  return {
    ...row,
    education_level: "Licenciatura",
    country: "Angola",
    suspension_reason: row.suspended ? "Partilha de conteúdo impróprio" : null,
    suspended_at: row.suspended ? new Date(now.getTime() - 2 * DAY).toISOString() : null,
    counts: { subjects: 6, tasks: 23, tasks_completed: 15, events: 31, assessments: 9, ai_conversations: 4 },
  };
}

export function demoAudit(now: Date): AuditRow[] {
  const rows: [string, string | null, Record<string, unknown>][] = [
    ["user.suspend", "rita.fernandes@exemplo.ao", { reason: "Partilha de conteúdo impróprio" }],
    ["announcement.create", null, { title: "Manutenção programada" }],
    ["user.role", "luisa.domingos@exemplo.ao", { role: "admin" }],
    ["user.resend_confirmation", "pedro.kiala@exemplo.ao", {}],
    ["user.password_reset", "joao.manuel@exemplo.ao", {}],
  ];
  return rows.map(([action, target, details], i) => ({
    id: rows.length - i,
    actor_email: "ana.pereira@exemplo.ao",
    action,
    target_email: target,
    details,
    created_at: new Date(now.getTime() - (i * 7 + 1) * 3_600_000).toISOString(),
    total_count: rows.length,
  }));
}

export function demoAnnouncements(now: Date): Announcement[] {
  return [
    {
      id: "a0000000-0000-4000-8000-000000000001",
      title: "Manutenção programada",
      body: "A AULORA vai estar indisponível no sábado entre as 22h e as 23h.",
      level: "warning",
      active: true,
      starts_at: null,
      ends_at: new Date(now.getTime() + 5 * DAY).toISOString(),
      created_at: new Date(now.getTime() - DAY).toISOString(),
    },
    {
      id: "a0000000-0000-4000-8000-000000000002",
      title: "Novidade: planos de estudo no Planner",
      body: "Pede um plano à AULORA AI e adiciona-o ao teu Planner com um clique.",
      level: "success",
      active: false,
      starts_at: null,
      ends_at: null,
      created_at: new Date(now.getTime() - 9 * DAY).toISOString(),
    },
  ];
}

export const DEMO_FUNNEL: ActivationFunnel = {
  registered: 248,
  confirmed: 221,
  with_subject: 187,
  with_task: 152,
  with_event: 131,
  used_ai: 118,
};

export const DEMO_INSTITUTIONS: InstitutionCount[] = [
  { institution: "Universidade Agostinho Neto", users: 74 },
  { institution: "ISPTEC", users: 41 },
  { institution: "Universidade Católica de Angola", users: 33 },
  { institution: "Universidade Metodista", users: 19 },
  { institution: "Universidade Lusíada", users: 12 },
];

const AI_PATTERN = [41, 52, 38, 66, 70, 22, 18, 74, 88, 95, 81, 77, 35, 30, 102, 118, 97, 90, 84, 41, 37, 120, 131, 126, 115, 109, 52, 48, 140, 152];

export function demoAiByDay(now: Date): DayCount[] {
  return AI_PATTERN.map((value, i) => ({
    day: new Date(now.getTime() - (AI_PATTERN.length - 1 - i) * DAY).toISOString().slice(0, 10),
    value,
  }));
}

export function demoTickets(now: Date): AdminTicket[] {
  const base: Omit<AdminTicket, "total_count">[] = [
    {
      id: "b0000000-0000-4000-8000-000000000001",
      user_id: "00000000-0000-4000-8000-000000000002",
      user_email: "joao.manuel@exemplo.ao",
      user_name: "João Manuel",
      category: "erro",
      subject: "Não consigo adicionar o plano ao Planner",
      message: "Peço um plano à AULORA AI, carrego em Adicionar ao Planner e aparece um erro.",
      status: "open",
      admin_reply: null,
      replied_at: null,
      created_at: new Date(now.getTime() - 3 * 3_600_000).toISOString(),
    },
    {
      id: "b0000000-0000-4000-8000-000000000002",
      user_id: "00000000-0000-4000-8000-000000000003",
      user_email: "maria.santos@exemplo.ao",
      user_name: "Maria dos Santos",
      category: "sugestao",
      subject: "Exportar notas para PDF",
      message: "Seria ótimo poder exportar a minha pauta de notas em PDF para mostrar aos meus pais.",
      status: "in_progress",
      admin_reply: "Obrigado pela sugestão! Já está na nossa lista.",
      replied_at: new Date(now.getTime() - 20 * 3_600_000).toISOString(),
      created_at: new Date(now.getTime() - 2 * DAY).toISOString(),
    },
    {
      id: "b0000000-0000-4000-8000-000000000003",
      user_id: "00000000-0000-4000-8000-000000000004",
      user_email: "pedro.kiala@exemplo.ao",
      user_name: "Pedro Kiala",
      category: "conta",
      subject: "Não recebi o código de confirmação",
      message: "Criei a conta mas o código não chegou, nem no spam.",
      status: "resolved",
      admin_reply: "Reenviámos o código. Confirma a pasta Promoções do Gmail.",
      replied_at: new Date(now.getTime() - 4 * DAY).toISOString(),
      created_at: new Date(now.getTime() - 5 * DAY).toISOString(),
    },
  ];
  return base.map((t) => ({ ...t, total_count: base.length }));
}

export const DEMO_TICKET_COUNTS: TicketCounts = { open: 1, in_progress: 1, resolved: 1 };

export function demoNotes(now: Date): AdminNote[] {
  return [
    {
      id: "c0000000-0000-4000-8000-000000000001",
      author_email: "ana.pereira@exemplo.ao",
      body: "Avisada por email antes da suspensão. Rever dentro de 30 dias.",
      created_at: new Date(now.getTime() - 2 * DAY).toISOString(),
    },
  ];
}
