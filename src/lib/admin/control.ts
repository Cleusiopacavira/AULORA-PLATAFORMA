import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AdminResult } from "./queries";
import type { AdminArea, AdminRole, AdminTicket2, TicketEvent, UserFilter, UserSort } from "./types";

/*
 * Leituras do Control Center (SQL 18). Cada função do Supabase volta a verificar o papel e a área
 * de quem pede; aqui só se traduzem os erros. "setup" = o SQL 18 ainda não foi executado.
 */

type PgError = { code?: string; message?: string } | null;
function fail(error: PgError): { data: null; error: "setup" | "forbidden" | "error" } {
  if (["PGRST202", "PGRST205", "42883", "42P01"].includes(error?.code ?? "")) return { data: null, error: "setup" };
  if (error?.code === "42501" || /forbidden|mfa_required/.test(error?.message ?? "")) return { data: null, error: "forbidden" };
  console.error("[AULORA admin]", error?.message);
  return { data: null, error: "error" };
}
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<AdminResult<T>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, args);
  return error ? fail(error) : { data: data as T, error: null };
}

/* ---------- visão geral ---------- */
export type OverviewDay = { day: string; signups: number; users: number; active: number; ai_ok: number; ai_failed: number };
export type Overview = {
  days: number;
  today: string;
  users_total: number;
  users_confirmed: number;
  users_suspended: number;
  signups: number;
  signups_prev: number;
  active: number;
  active_prev: number;
  dau: number;
  wau: number;
  mau: number;
  tracked_since: string | null;
  ai_ok: number;
  ai_ok_prev: number;
  ai_failed: number;
  ai_since: string | null;
  series: OverviewDay[];
  institutions: { name: string; value: number }[];
};
export const getOverview = (days: number) => rpc<Overview>("admin_overview", { p_days: days });

export type ModuleRow = { key: string; users_30d: number; items: number; ai_requests_7d: number | null; ai_failed_7d: number | null };
export const getModuleOverview = () => rpc<{ today: string; modules: ModuleRow[] }>("admin_module_overview");

export type Alerts = {
  tickets_open?: number;
  tickets_urgent?: number;
  tickets_mine?: number;
  ai_total_1h?: number;
  ai_failed_1h?: number;
  critical_24h?: number;
  critical_recent?: { action: string; actor: string | null; target: string | null; at: string }[];
};
export const getAlerts = () => rpc<Alerts>("admin_alerts");

/* ---------- utilizadores ---------- */
export type UserRow2 = {
  id: string;
  email: string;
  full_name: string | null;
  institution: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  role: AdminRole | null;
  suspended: boolean;
  last_active: string | null;
  total_count: number;
};
export const listUsers2 = (o: { search?: string; filter?: UserFilter; institution?: string; sort?: UserSort; limit: number; offset: number }) =>
  rpc<UserRow2[]>("admin_list_users2", {
    p_search: o.search || null,
    p_filter: o.filter ?? "all",
    p_institution: o.institution || null,
    p_sort: o.sort ?? "created_desc",
    p_limit: o.limit,
    p_offset: o.offset,
  });
export const listInstitutions = () => rpc<{ name: string; users: number }[]>("admin_institutions");
export type HistoryRow = { id: number; actor_email: string | null; action: string; details: Record<string, unknown>; created_at: string };
export const getUserHistory = (userId: string) => rpc<HistoryRow[]>("admin_user_history", { p_user: userId, p_limit: 30 });

/* ---------- segurança ---------- */
export type StaffRow = {
  user_id: string;
  email: string;
  full_name: string | null;
  role: AdminRole;
  permissions: AdminArea[] | null;
  last_sign_in_at: string | null;
  has_2fa: boolean;
  added_at: string;
  sessions: number;
};
export const listStaff = () => rpc<StaffRow[]>("admin_list_staff");
export type SessionRow = { id: string; created_at: string; updated_at: string | null; aal: string | null; user_agent: string | null; is_current: boolean };
export const listSessions = (userId: string) => rpc<SessionRow[]>("admin_list_sessions", { p_user: userId });

/* ---------- auditoria ---------- */
export type AuditRow2 = {
  id: number;
  actor_email: string | null;
  action: string;
  resource: string;
  target_email: string | null;
  details: Record<string, unknown>;
  result: string;
  critical: boolean;
  created_at: string;
  total_count: number;
};
export const searchAudit = (o: { action?: string; search?: string; from?: string; to?: string; limit: number; offset: number }) =>
  rpc<AuditRow2[]>("admin_audit_search", {
    p_action: o.action || null,
    p_actor: null,
    p_search: o.search || null,
    p_from: o.from || null,
    p_to: o.to || null,
    p_limit: o.limit,
    p_offset: o.offset,
  });

/* ---------- suporte ---------- */
export const listTickets2 = (o: { status: string; search?: string; priority?: string; assigned?: string; limit: number; offset: number }) =>
  rpc<AdminTicket2[]>("admin_list_tickets2", {
    p_status: o.status,
    p_search: o.search || null,
    p_priority: o.priority || null,
    p_assigned: o.assigned || null,
    p_limit: o.limit,
    p_offset: o.offset,
  });
export const getTicketEvents = (id: string) => rpc<TicketEvent[]>("admin_ticket_events", { p_id: id });
export const listSupportAgents = () => rpc<{ user_id: string; email: string; role: AdminRole }[]>("admin_support_agents");

/* ---------- AI ---------- */
export type AiErrorRow = { created_at: string; route: string; provider: string; model: string; ms: number; error: string | null };
export const getAiErrors = (hours = 72) => rpc<AiErrorRow[]>("admin_ai_errors", { p_hours: hours, p_limit: 30 });
export type AiRouteRow = { route: string; total: number; failed: number; avg_ms: number | null; p95_ms: number | null; users: number };
export const getAiByRoute = (hours = 168) => rpc<AiRouteRow[]>("admin_ai_by_route", { p_hours: hours });

export type Frequency = { registered: number; active_30d: number; buckets: { label: string; value: number }[] };
export const getActivityFrequency = () => rpc<Frequency>("admin_activity_frequency");

export type AiOutcomes = {
  requests: number;
  answered: number;
  recovered: number;
  unanswered: number;
  attempts: number;
  failed_attempts: number;
  avg_ms: number | null;
  p95_ms: number | null;
  tracked: boolean;
};
export const getAiOutcomes = (hours = 24) => rpc<AiOutcomes>("admin_ai_outcomes", { p_hours: hours });
