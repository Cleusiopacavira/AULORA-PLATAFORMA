import "server-only";
import { createClient } from "@/lib/supabase/server";
import type {
  ActivationFunnel,
  AdminNote,
  AdminRole,
  AdminStats,
  AdminTicket,
  AdminUserDetail,
  AdminUserRow,
  Announcement,
  AuditRow,
  DayCount,
  InstitutionCount,
  SignupDay,
  TicketCounts,
  TicketStatus,
  UserFilter,
} from "./types";

/*
 * Leituras do painel de admin. Tudo passa pelas funções SECURITY DEFINER do Supabase
 * (supabase-config/sql/04_admin.sql), que voltam a confirmar que quem pede é admin.
 */

export type AdminResult<T> = { data: T; error: null } | { data: null; error: "setup" | "forbidden" | "error" };

type PgError = { code?: string; message?: string } | null;

/** Função/tabela inexistente = o SQL 04 ainda não foi executado. */
function isMissing(error: PgError) {
  return ["PGRST202", "PGRST205", "42883", "42P01"].includes(error?.code ?? "");
}

function fail(error: PgError): { data: null; error: "setup" | "forbidden" | "error" } {
  if (isMissing(error)) return { data: null, error: "setup" };
  if (error?.code === "42501" || /forbidden/.test(error?.message ?? "")) return { data: null, error: "forbidden" };
  console.error("[AULORA admin]", error?.message);
  return { data: null, error: "error" };
}

/** Papel de admin de quem está autenticado (null = não é admin). */
export async function getAdminRole(): Promise<AdminResult<AdminRole | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_role");
  if (error) return fail(error);
  return { data: (data as AdminRole | null) ?? null, error: null };
}

export async function getAdminStats(): Promise<AdminResult<AdminStats>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_stats");
  return error ? fail(error) : { data: data as AdminStats, error: null };
}

export async function getSignupsByDay(days = 30): Promise<AdminResult<SignupDay[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_signups_by_day", { p_days: days });
  if (error) return fail(error);
  return { data: (data as { day: string; signups: number | string }[]).map((d) => ({ day: d.day, signups: Number(d.signups) })), error: null };
}

export async function listUsers(opts: { search?: string; filter?: UserFilter; limit?: number; offset?: number }): Promise<AdminResult<AdminUserRow[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users", {
    p_search: opts.search || null,
    p_filter: opts.filter ?? "all",
    p_limit: opts.limit ?? 25,
    p_offset: opts.offset ?? 0,
  });
  if (error) return fail(error);
  return { data: (data as AdminUserRow[]).map((u) => ({ ...u, total_count: Number(u.total_count) })), error: null };
}

export async function getUserDetail(id: string): Promise<AdminResult<AdminUserDetail | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_user", { p_user: id });
  return error ? fail(error) : { data: (data as AdminUserDetail | null) ?? null, error: null };
}

export async function listAudit(limit = 50, offset = 0): Promise<AdminResult<AuditRow[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_audit_list", { p_limit: limit, p_offset: offset });
  if (error) return fail(error);
  return { data: (data as AuditRow[]).map((r) => ({ ...r, total_count: Number(r.total_count) })), error: null };
}

/** Para o admin, o RLS devolve todos os anúncios (ativos e inativos). */
export async function listAnnouncements(): Promise<AdminResult<Announcement[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .select("id, title, body, level, active, starts_at, ends_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  return error ? fail(error) : { data: (data ?? []) as Announcement[], error: null };
}

export async function getActivationFunnel(): Promise<AdminResult<ActivationFunnel>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_activation_funnel");
  return error ? fail(error) : { data: data as ActivationFunnel, error: null };
}

export async function getTopInstitutions(limit = 6): Promise<AdminResult<InstitutionCount[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_top_institutions", { p_limit: limit });
  if (error) return fail(error);
  return { data: (data as { institution: string; users: number | string }[]).map((r) => ({ institution: r.institution, users: Number(r.users) })), error: null };
}

export async function getAiMessagesByDay(days = 30): Promise<AdminResult<DayCount[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_ai_messages_by_day", { p_days: days });
  if (error) return fail(error);
  return { data: (data as { day: string; messages: number | string }[]).map((r) => ({ day: r.day, value: Number(r.messages) })), error: null };
}

export async function listTickets(status: TicketStatus | "all", limit = 30, offset = 0): Promise<AdminResult<AdminTicket[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_tickets", { p_status: status, p_limit: limit, p_offset: offset });
  if (error) return fail(error);
  return { data: (data as AdminTicket[]).map((t) => ({ ...t, total_count: Number(t.total_count) })), error: null };
}

export async function getTicketCounts(): Promise<AdminResult<TicketCounts>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_ticket_counts");
  return error ? fail(error) : { data: data as TicketCounts, error: null };
}

export async function listNotes(userId: string): Promise<AdminResult<AdminNote[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_notes", { p_user: userId });
  return error ? fail(error) : { data: (data ?? []) as AdminNote[], error: null };
}
