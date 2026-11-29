import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/user";
import { createClient } from "@/lib/supabase/server";
import { getSubjects } from "@/lib/academic/queries";
import { SITE_URL } from "@/lib/site";
import type { KambaCard, KambaDate, KambaExercise } from "@/lib/kamba/result";
import { KambaNote, type KambaNoteData } from "./KambaNote";
import type { KambaChatMessage } from "./KambaChat";

export const metadata = { title: "Kamba" };

export default async function KambaNotePage({ params }: PageProps<"/dashboard/kamba/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (user.preview || !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data }, subjects, decks, chat] = await Promise.all([
    supabase.from("kamba_notes").select("id, title, subject_id, explanation, summary, exercises, cards, dates, share_code, views, created_at").eq("id", id).maybeSingle(),
    getSubjects(),
    supabase.from("review_decks").select("id, title").order("created_at", { ascending: false }).limit(50),
    supabase.from("kamba_messages").select("id, role, content").eq("note_id", id).order("created_at").limit(100),
  ]);
  if (!data) notFound();

  const note: KambaNoteData = {
    id: data.id,
    title: data.title,
    subject_id: data.subject_id,
    explanation: data.explanation,
    summary: (data.summary ?? []) as string[],
    exercises: (data.exercises ?? []) as KambaExercise[],
    cards: (data.cards ?? []) as KambaCard[],
    dates: (data.dates ?? []) as KambaDate[],
    share_code: data.share_code,
    views: data.views ?? 0,
  };
  return (
    <KambaNote
      note={note}
      subjects={subjects.map((s) => ({ id: s.id, name: s.name, color: s.color }))}
      decks={(decks.data ?? []).map((d) => ({ id: d.id as string, title: d.title as string }))}
      siteUrl={SITE_URL}
      chat={(chat.data ?? []) as KambaChatMessage[]}
      chatAvailable={!chat.error}
    />
  );
}
