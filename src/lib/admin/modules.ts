import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { DayCount } from "./types";
import type { AdminResult } from "./queries";

/* Leituras do painel de admin sobre os módulos novos (SQL 14). */

export type ModuleStats = {
  kamba_total: number;
  kamba_7d: number;
  kamba_today: number;
  kamba_users_7d: number;
  kamba_shared: number;
  kamba_views: number;
  kamba_messages: number;
  review_decks: number;
  review_cards: number;
  review_7d: number;
  review_users_7d: number;
  mochila_files: number;
  mochila_bytes: number;
  mochila_users: number;
  push_devices: number;
  push_users: number;
  notif_sent_7d: number;
  notif_7d: number;
  notif_failed_7d: number;
};

export type UserModules = {
  kamba_notes: number;
  kamba_shared: number;
  review_cards: number;
  review_7d: number;
  mochila_files: number;
  mochila_bytes: number;
  push_devices: number;
};

export type SharedNote = {
  id: string;
  title: string;
  subject: string | null;
  views: number;
  shared_at: string | null;
  share_code: string;
  user_id: string;
  user_email: string | null;
};

type PgError = { code?: string; message?: string } | null;
function fail(error: PgError): { data: null; error: "setup" | "forbidden" | "error" } {
  if (["PGRST202", "PGRST205", "42883", "42P01"].includes(error?.code ?? "")) return { data: null, error: "setup" };
  if (error?.code === "42501" || /forbidden/.test(error?.message ?? "")) return { data: null, error: "forbidden" };
  console.error("[AULORA admin]", error?.message);
  return { data: null, error: "error" };
}

const toNumbers = <T extends object>(o: unknown) =>
  Object.fromEntries(Object.entries((o ?? {}) as Record<string, unknown>).map(([k, v]) => [k, Number(v) || 0])) as T;

export async function getModuleStats(): Promise<AdminResult<ModuleStats>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_module_stats");
  return error ? fail(error) : { data: toNumbers<ModuleStats>(data), error: null };
}

export async function getKambaByDay(days = 30): Promise<AdminResult<DayCount[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_kamba_by_day", { p_days: days });
  if (error) return fail(error);
  return { data: ((data ?? []) as { day: string; count: number | string }[]).map((d) => ({ day: String(d.day).slice(0, 10), value: Number(d.count) })), error: null };
}

export async function getUserModules(userId: string): Promise<AdminResult<UserModules>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_user_modules", { p_user: userId });
  return error ? fail(error) : { data: toNumbers<UserModules>(data), error: null };
}

export async function listSharedNotes(search: string, limit = 30, offset = 0): Promise<AdminResult<SharedNote[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_shared", { p_search: search || null, p_limit: limit, p_offset: offset });
  return error ? fail(error) : { data: (data ?? []) as SharedNote[], error: null };
}
