"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { requireAdmin } from "@/lib/admin/access";
import { SITE_URL } from "@/lib/site";
import type { ActionResult } from "@/app/dashboard/actions";

/*
 * Ações do painel de admin. A autorização real acontece nas funções do Supabase
 * (04_admin.sql); aqui confirma-se também o acesso e traduzem-se os erros.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PREVIEW = { ok: false, error: "Modo de pré-visualização: nada é gravado. Entra com uma conta de admin." } as const;

function message(error: { code?: string; message?: string }): string {
  const m = error.message ?? "";
  if (/cannot_target_self/.test(m)) return "Não podes fazer isto à tua própria conta.";
  if (/forbidden/.test(m) || error.code === "42501") return "Não tens permissão para esta ação.";
  if (/not_found/.test(m)) return "Utilizador não encontrado.";
  if (/invalid_dates/.test(m)) return "A data de fim tem de ser depois da data de início.";
  console.error("[AULORA admin]", m);
  return "Não foi possível concluir a ação. Tenta novamente.";
}

async function guard(): Promise<ActionResult | null> {
  const access = await requireAdmin();
  if (access.status !== "ok") return { ok: false, error: "O painel de admin ainda não está configurado." };
  if (access.preview) return PREVIEW;
  return null;
}

/** Endereço do site para os links dos emails. */
async function origin(): Promise<string> {
  const h = await headers();
  const o = h.get("origin");
  return o && /^https?:\/\//.test(o) ? o : SITE_URL;
}

/** Cliente sem sessão (não grava cookies no browser do admin) para enviar emails a outro utilizador. */
function plainClient() {
  const { url, key } = getSupabaseEnv();
  return createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" } });
}

export async function setSuspension(userId: string, suspend: boolean, reason?: string): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  if (!UUID_RE.test(userId)) return { ok: false, error: "Utilizador inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_suspension", {
    p_user: userId,
    p_suspend: suspend,
    p_reason: typeof reason === "string" ? reason.slice(0, 500) : null,
  });
  if (error) return { ok: false, error: message(error) };
  refresh();
  return { ok: true };
}

export async function setRole(userId: string, role: "admin" | "super_admin" | "none"): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  if (!UUID_RE.test(userId) || !["admin", "super_admin", "none"].includes(role)) return { ok: false, error: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_role", { p_user: userId, p_role: role });
  if (error) return { ok: false, error: message(error) };
  refresh();
  return { ok: true };
}

export async function deleteUser(userId: string, confirmEmail: string): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  if (!UUID_RE.test(userId)) return { ok: false, error: "Utilizador inválido." };
  const supabase = await createClient();
  // Confirmação: o admin tem de escrever o email exato da conta.
  const { data: user } = await supabase.rpc("admin_get_user", { p_user: userId });
  const email = (user as { email?: string } | null)?.email;
  if (!email || email.toLowerCase() !== (confirmEmail ?? "").trim().toLowerCase()) {
    return { ok: false, error: "O email escrito não corresponde ao da conta." };
  }
  const { error } = await supabase.rpc("admin_delete_user", { p_user: userId });
  if (error) return { ok: false, error: message(error) };
  return { ok: true };
}

export async function sendAccountEmail(userId: string, kind: "confirmation" | "password_reset"): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  if (!UUID_RE.test(userId)) return { ok: false, error: "Utilizador inválido." };
  const supabase = await createClient();
  const action = kind === "confirmation" ? "user.resend_confirmation" : "user.password_reset";
  const { data: email, error } = await supabase.rpc("admin_prepare_email", { p_user: userId, p_action: action });
  if (error || typeof email !== "string") return { ok: false, error: message(error ?? {}) };

  const base = await origin();
  const auth = plainClient().auth;
  const { error: sendError } =
    kind === "confirmation"
      ? await auth.resend({ type: "signup", email, options: { emailRedirectTo: `${base}/auth/callback` } })
      : await auth.resetPasswordForEmail(email, { redirectTo: `${base}/auth/callback?next=/reset-password` });
  if (sendError) {
    if (sendError.status === 429) return { ok: false, error: "Limite de emails atingido. Tenta daqui a alguns minutos." };
    console.error("[AULORA admin] envio de email:", sendError.message);
    return { ok: false, error: "Não foi possível enviar o email." };
  }
  refresh();
  return { ok: true };
}

export type AnnouncementInput = {
  id?: string;
  title: string;
  body: string;
  level: "info" | "warning" | "success";
  active: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
};

export async function saveAnnouncement(input: AnnouncementInput): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  const title = (input.title ?? "").trim().slice(0, 120);
  if (!title) return { ok: false, error: "Indica um título." };
  if (!["info", "warning", "success"].includes(input.level)) return { ok: false, error: "Tipo inválido." };
  const toIso = (v?: string | null) => {
    if (!v) return null;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d.toISOString();
  };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_save_announcement", {
    p_id: input.id && UUID_RE.test(input.id) ? input.id : null,
    p_title: title,
    p_body: (input.body ?? "").trim().slice(0, 1000),
    p_level: input.level,
    p_active: Boolean(input.active),
    p_starts: toIso(input.starts_at),
    p_ends: toIso(input.ends_at),
  });
  if (error) return { ok: false, error: message(error) };
  refresh();
  return { ok: true };
}

export async function deleteAnnouncement(id: string): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  if (!UUID_RE.test(id)) return { ok: false, error: "Anúncio inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_announcement", { p_id: id });
  if (error) return { ok: false, error: message(error) };
  refresh();
  return { ok: true };
}

/* ---------- Suporte ---------- */

export async function updateTicket(id: string, status: "open" | "in_progress" | "resolved", reply?: string): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  if (!UUID_RE.test(id) || !["open", "in_progress", "resolved"].includes(status)) return { ok: false, error: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_ticket", {
    p_id: id,
    p_status: status,
    p_reply: typeof reply === "string" ? reply.slice(0, 4000) : null,
  });
  if (error) return { ok: false, error: message(error) };
  refresh();
  return { ok: true };
}

/* ---------- Notas internas ---------- */

export async function addNote(userId: string, body: string): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  const text = (body ?? "").trim().slice(0, 2000);
  if (!UUID_RE.test(userId) || !text) return { ok: false, error: "Escreve a nota." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_add_note", { p_user: userId, p_body: text });
  if (error) return { ok: false, error: message(error) };
  refresh();
  return { ok: true };
}

export async function deleteNote(id: string): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  if (!UUID_RE.test(id)) return { ok: false, error: "Nota inválida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_note", { p_id: id });
  if (error) return { ok: false, error: message(error) };
  refresh();
  return { ok: true };
}

/* ---------- Definições (só super admin; confirmado também na base de dados) ---------- */

export type SettingsInput = {
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  registrationsOpen: boolean;
  aiMessagesPerHour: number;
};

export async function saveSettings(input: SettingsInput): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  const limit = Math.round(Number(input.aiMessagesPerHour));
  if (!Number.isFinite(limit) || limit < 0 || limit > 500) return { ok: false, error: "O limite da AI tem de estar entre 0 e 500." };
  const supabase = await createClient();
  const updates: [string, unknown][] = [
    ["maintenance", { enabled: Boolean(input.maintenanceEnabled), message: (input.maintenanceMessage ?? "").slice(0, 500) }],
    ["registrations_open", Boolean(input.registrationsOpen)],
    ["ai_messages_per_hour", limit],
  ];
  for (const [key, value] of updates) {
    const { error } = await supabase.rpc("admin_set_setting", { p_key: key, p_value: value });
    if (error) return { ok: false, error: message(error) };
  }
  refresh();
  return { ok: true };
}
