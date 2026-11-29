import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { getDeck, getDueCards } from "@/lib/review/queries";
import { DEMO_CARDS, DEMO_DECKS } from "@/lib/review/demo";
import { StudySession } from "./StudySession";

export const metadata = { title: "Estudar" };

export default async function StudyPage({ searchParams }: PageProps<"/dashboard/review/study">) {
  const sp = await searchParams;
  const deckId = typeof sp.deck === "string" && /^[0-9a-f-]{36}$/i.test(sp.deck) ? sp.deck : undefined;
  const user = await getCurrentUser();
  await connection();

  if (user.preview) {
    return <StudySession cards={DEMO_CARDS} deckTitle={DEMO_DECKS[0].title} deckId={DEMO_DECKS[0].id} preview />;
  }

  const [deck, cards] = await Promise.all([deckId ? getDeck(deckId) : null, getDueCards(new Date(), deckId)]);
  return <StudySession cards={cards} deckTitle={deck?.title ?? null} deckId={deck?.id ?? null} preview={false} />;
}
