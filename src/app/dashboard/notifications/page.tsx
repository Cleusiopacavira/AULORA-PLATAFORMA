import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { NotificationsBoard } from "./NotificationsBoard";
import { DEFAULT_PREFS, type AppNotification, type NotificationPrefs } from "./types";

export const metadata: Metadata = { title: "Notificações" };

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  let prefs: NotificationPrefs = DEFAULT_PREFS;
  let items: AppNotification[] = [];
  let devices = 0;
  let available = true;

  if (!user.preview) {
    const supabase = await createClient();
    const [p, n, d] = await Promise.all([
      // "*": a coluna reviews_enabled só existe depois do SQL 09.
      supabase.from("notification_prefs").select("*").maybeSingle(),
      supabase.from("notifications").select("id, kind, title, body, url, fire_at, read_at").order("fire_at", { ascending: false }).limit(50),
      supabase.from("push_subscriptions").select("id", { count: "exact", head: true }),
    ]);
    if (p.error || n.error) available = false;
    else {
      const row = (p.data ?? {}) as Partial<NotificationPrefs>;
      prefs = {
        events_enabled: row.events_enabled ?? DEFAULT_PREFS.events_enabled,
        event_minutes: row.event_minutes ?? DEFAULT_PREFS.event_minutes,
        assessments_enabled: row.assessments_enabled ?? DEFAULT_PREFS.assessments_enabled,
        assessment_days: row.assessment_days ?? DEFAULT_PREFS.assessment_days,
        tasks_enabled: row.tasks_enabled ?? DEFAULT_PREFS.tasks_enabled,
        task_hours: row.task_hours ?? DEFAULT_PREFS.task_hours,
        reviews_enabled: row.reviews_enabled ?? DEFAULT_PREFS.reviews_enabled,
      };
      items = (n.data ?? []) as AppNotification[];
      devices = d.count ?? 0;
    }
  }

  return (
    <NotificationsBoard
      initialPrefs={prefs}
      items={items}
      devices={devices}
      available={available}
      preview={user.preview}
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
    />
  );
}
