import { readSupabaseEnv } from "@/lib/supabase/env";
import { isAllowedEndpoint, readVapidKeys, sendPush, type PushSubscriptionKeys } from "@/lib/push/webpush";

/*
 * Envia as notificações push dos lembretes.
 * Chamado a cada minuto pelo agendador do Supabase (pg_cron + pg_net), com o segredo que só a
 * base de dados conhece. A rota não guarda o segredo: passa-o à base de dados, que o confirma.
 */

export const maxDuration = 60;

type Claimed = {
  notifications: { id: string; user_id: string; kind: string; title: string; body: string; url: string }[];
  subscriptions: (PushSubscriptionKeys & { user_id: string })[];
};

async function rpc<T>(fn: string, args: object): Promise<{ ok: true; data: T } | { ok: false; status: number }> {
  const env = readSupabaseEnv();
  if (!env) return { ok: false, status: 500 };
  const res = await fetch(`${env.url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: env.key, Authorization: `Bearer ${env.key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, data: (await res.json()) as T };
}

/** Corre `fn` sobre `items` com no máximo `limit` pedidos em simultâneo. */
async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

export async function POST(request: Request) {
  const secret = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!secret) return Response.json({ error: "forbidden" }, { status: 403 });

  const keys = readVapidKeys();
  if (!keys) {
    console.error("[AULORA push] Faltam NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY.");
    return Response.json({ error: "not configured" }, { status: 503 });
  }

  const claimed = await rpc<Claimed>("push_claim", { p_secret: secret, p_limit: 200 });
  if (!claimed.ok) {
    // 401/403 = segredo errado (a base de dados recusou).
    const status = claimed.status === 401 || claimed.status === 403 ? 403 : 502;
    return Response.json({ error: status === 403 ? "forbidden" : "claim failed" }, { status });
  }

  const { notifications, subscriptions } = claimed.data;
  if (!notifications.length) return Response.json({ sent: 0 });

  const byUser = new Map<string, PushSubscriptionKeys[]>();
  for (const s of subscriptions) {
    if (!isAllowedEndpoint(s.endpoint)) continue;
    byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  }

  const sent: string[] = [];
  const failed: string[] = [];
  const gone = new Set<string>();
  const okEndpoints = new Set<string>();

  await pool(notifications, 8, async (n) => {
    const message = { id: n.id, title: n.title, body: n.body, url: n.url, tag: `${n.kind}-${n.id}` };
    let delivered = false;
    for (const sub of byUser.get(n.user_id) ?? []) {
      if (gone.has(sub.endpoint)) continue;
      const r = await sendPush(sub, message, keys);
      if (r.ok) {
        delivered = true;
        okEndpoints.add(sub.endpoint);
      } else if (r.gone) gone.add(sub.endpoint);
    }
    (delivered ? sent : failed).push(n.id);
  });

  const report = await rpc("push_report", {
    p_secret: secret,
    p_sent: sent,
    p_failed: failed,
    p_gone: [...gone],
    p_ok: [...okEndpoints],
  });
  if (!report.ok) console.error("[AULORA push] push_report falhou:", report.status);

  return Response.json({ sent: sent.length, failed: failed.length, removed: gone.size });
}
