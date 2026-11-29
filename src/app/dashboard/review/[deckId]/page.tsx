import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { getSubjects } from "@/lib/academic/queries";
import { getDeck, getDeckCards } from "@/lib/review/queries";
import { DEMO_CARDS, DEMO_DECKS, DEMO_DECK_ID } from "@/lib/review/demo";
import { DeckBoard } from "./DeckBoard";

export const metadata = { title: "Baralho" };

export default async function DeckPage({ params }: PageProps<"/dashboard/review/[deckId]">) {
  const { deckId } = await params;
  const user = await getCurrentUser();
  await connection();
  const nowIso = new Date().toISOString();

  if (user.preview) {
    const deck = DEMO_DECKS.find((d) => d.id === deckId) ?? DEMO_DECKS[0];
    return <DeckBoard deck={deck} cards={deck.id === DEMO_DECK_ID ? DEMO_CARDS : []} subjects={[]} nowIso={nowIso} preview />;
  }

  const deck = await getDeck(deckId);
  if (!deck) notFound();
  const [cards, subjects] = await Promise.all([getDeckCards(deck.id), getSubjects()]);
  return (
    <DeckBoard
      deck={deck}
      cards={cards}
      subjects={subjects.map((s) => ({ id: s.id, name: s.name, color: s.color }))}
      nowIso={nowIso}
      preview={false}
    />
  );
}
