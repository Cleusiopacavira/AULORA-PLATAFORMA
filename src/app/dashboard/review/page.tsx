import type { Metadata } from "next";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { getSubjects } from "@/lib/academic/queries";
import { getDecksWithCounts, getReviewStats } from "@/lib/review/queries";
import { DEMO_DECKS, DEMO_STATS } from "@/lib/review/demo";
import { ReviewHome } from "./ReviewHome";

export const metadata: Metadata = { title: "Revisão" };

export default async function ReviewPage() {
  const user = await getCurrentUser();
  await connection();
  const now = new Date();

  if (user.preview) {
    return <ReviewHome decks={DEMO_DECKS} stats={DEMO_STATS} subjects={[]} available preview />;
  }

  const [decks, stats, subjects] = await Promise.all([getDecksWithCounts(now), getReviewStats(now), getSubjects()]);
  return (
    <ReviewHome
      decks={decks ?? []}
      stats={stats ?? { dueNow: 0, reviewedToday: 0, streak: 0, totalCards: 0 }}
      subjects={subjects.map((s) => ({ id: s.id, name: s.name, color: s.color }))}
      available={decks !== null && stats !== null}
      preview={false}
    />
  );
}
