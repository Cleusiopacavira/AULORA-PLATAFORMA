import type { Metadata } from "next";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { createClient } from "@/lib/supabase/server";
import { getSubjects } from "@/lib/academic/queries";
import { KambaHome, type KambaListItem } from "./KambaHome";

export const metadata: Metadata = { title: "Kamba" };

export default async function KambaPage() {
  const user = await getCurrentUser();
  await connection();
  if (user.preview) {
    return (
      <KambaHome
        notes={[{ id: "demo", title: "Regra da cadeia (derivadas)", subject_id: null, created_at: "2026-11-28T19:00:00Z", shared: true, cards: 8 }]}
        subjects={[]}
        available
        preview
      />
    );
  }
  const supabase = await createClient();
  const [list, subjects] = await Promise.all([
    supabase.from("kamba_notes").select("id, title, subject_id, created_at, share_code, cards").order("created_at", { ascending: false }).limit(60),
    getSubjects(),
  ]);
  const notes: KambaListItem[] = (list.data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    subject_id: n.subject_id,
    created_at: n.created_at,
    shared: !!n.share_code,
    cards: Array.isArray(n.cards) ? n.cards.length : 0,
  }));
  return <KambaHome notes={notes} subjects={subjects.map((s) => ({ id: s.id, name: s.name, color: s.color }))} available={!list.error} preview={false} />;
}
