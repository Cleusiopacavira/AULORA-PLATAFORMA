"use server";

import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/app/dashboard/actions";
import { isAllowedEndpoint, readVapidKeys, sendPush } from "@/lib/push/webpush";
import { PREF_OPTIONS, type AppNotification, type NotificationPrefs } from "./types";

/*
 * Notificações do estudante. Tudo passa pelo RLS (cada um só vê e mexe nas suas).
 * Criar lembretes e registar dispositivos é feito por funções da base de dados que validam tudo.
 */

const NOT_AUTHED: ActionResult = { ok: false, error: "Precisas de ter sessão iniciada. No modo de pré-visualização nada é gravado." };

async function authed() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ? { supabase, userId: data.user.id } : null;
}

/** Últimas notificações + número de não lidas (para o sino). */
export async function getMyNotifications(): Promise<{ items: AppNotification[]; unread: number; available: boolean }> {
  const ctx = await authed();
  if (!ctx) return { items: [], unread: 0, available: false };
  const [list, count] = await Promise.all([
    ctx.supabase.from("notifications").select("id, kind, title, body, url, fire_at, read_at").order("fire_at", { ascending: false }).limit(30),
    ctx.supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  if (list.error) return { items: [], unread: 0, available: false };
  return { items: (list.data ?? []) as AppNotification[], unread: count.count ?? 0, available: true };
}

export async function markNotificationsRead(ids?: string[]): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  let q = ctx.supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (ids) {
    const valid = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 100);
    if (!valid.length) return { ok: true };
    q = q.in("id", valid);
  }
  const { error } = await q;
  return error ? { ok: false, error: "Não foi possível atualizar." } : { ok: true };
}

/* ---------------- preferências ---------------- */

export async function saveNotificationPrefs(input: NotificationPrefs): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const pick = (v: unknown, allowed: readonly number[], fallback: number) => (allowed.includes(Number(v)) ? Number(v) : fallback);
  const row = {
    user_id: ctx.userId,
    events_enabled: input.events_enabled === true,
    event_minutes: pick(input.event_minutes, PREF_OPTIONS.eventMinutes.map((o) => o.value), 15),
    assessments_enabled: input.assessments_enabled === true,
    assessment_days: pick(input.assessment_days, PREF_OPTIONS.assessmentDays.map((o) => o.value), 1),
    tasks_enabled: input.tasks_enabled === true,
    task_hours: pick(input.task_hours, PREF_OPTIONS.taskHours.map((o) => o.value), 24),
    reviews_enabled: input.reviews_enabled !== false,
    updated_at: new Date().toISOString(),
  };
  let { error } = await ctx.supabase.from("notification_prefs").upsert(row, { onConflict: "user_id" });
  // Antes do SQL 09 a coluna reviews_enabled não existe: guarda o resto.
  if (error && /reviews_enabled/.test(error.message)) {
    const { reviews_enabled: _omit, ...rest } = row;
    void _omit;
    ({ error } = await ctx.supabase.from("notification_prefs").upsert(rest, { onConflict: "user_id" }));
  }
  return error ? { ok: false, error: "Não foi possível guardar as preferências." } : { ok: true };
}

/* ---------------- dispositivos (push) ---------------- */

export async function savePushSubscription(sub: { endpoint: string; p256dh: string; auth: string }): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isAllowedEndpoint(sub?.endpoint) || !/^[A-Za-z0-9_-]{80,100}$/.test(sub.p256dh ?? "") || !/^[A-Za-z0-9_-]{16,32}$/.test(sub.auth ?? "")) {
    return { ok: false, error: "Este browser não é compatível com notificações push." };
  }
  const { error } = await ctx.supabase.rpc("push_subscribe", {
    p_endpoint: sub.endpoint,
    p_p256dh: sub.p256dh,
    p_auth: sub.auth,
    p_user_agent: null,
  });
  if (error) {
    console.error("[AULORA push] subscribe:", error.message);
    return { ok: false, error: "Não foi possível ativar as notificações neste dispositivo." };
  }
  return { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (typeof endpoint !== "string") return { ok: true };
  const { error } = await ctx.supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return error ? { ok: false, error: "Não foi possível desativar." } : { ok: true };
}

/** Cria uma notificação de teste e envia-a já para os dispositivos do estudante. */
export async function sendTestNotification(): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const keys = readVapidKeys();
  const { data, error } = await ctx.supabase.rpc("notification_test");
  if (error) {
    return { ok: false, error: error.message.includes("too many") ? "Espera uns segundos antes de testar outra vez." : "Não foi possível criar a notificação de teste." };
  }
  const n = data as { id: string; title: string; body: string; url: string };
  if (!keys) return { ok: false, error: "As notificações push ainda não estão configuradas no servidor." };

  const { data: subs } = await ctx.supabase.from("push_subscriptions").select("endpoint, p256dh, auth");
  if (!subs?.length) return { ok: false, error: "Ativa primeiro as notificações neste dispositivo." };
  const results = await Promise.all(
    subs.map((s) => sendPush(s, { id: n.id, title: n.title, body: n.body, url: n.url, tag: `test-${n.id}` }, keys, 120))
  );
  // Dispositivos que já não existem: apaga (o RLS deixa apagar os próprios).
  const gone = subs.filter((_, i) => results[i].gone).map((s) => s.endpoint);
  if (gone.length) await ctx.supabase.from("push_subscriptions").delete().in("endpoint", gone);
  return results.some((r) => r.ok) ? { ok: true } : { ok: false, error: "O serviço de push não aceitou a notificação. Desativa e ativa outra vez." };
}
