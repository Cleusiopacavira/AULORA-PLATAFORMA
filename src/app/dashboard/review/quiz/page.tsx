import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { getDeck, getDeckCards } from "@/lib/review/queries";
import { DEMO_CARDS, DEMO_DECKS } from "@/lib/review/demo";
import { QuizRunner } from "./QuizRunner";

export const metadata = { title: "Quiz" };

export default async function QuizPage({ searchParams }: PageProps<"/dashboard/review/quiz">) {
  const sp = await searchParams;
  const deckId = typeof sp.deck === "string" ? sp.deck : "";
  const user = await getCurrentUser();
  await connection();

  if (user.preview) {
    const d = DEMO_DECKS[0];
    return <QuizRunner deck={{ id: d.id, title: d.title }} cards={DEMO_CARDS.map(({ id, front, back }) => ({ id, front, back }))} />;
  }

  const deck = await getDeck(deckId);
  if (!deck) notFound();
  const cards = await getDeckCards(deck.id);
  return <QuizRunner deck={{ id: deck.id, title: deck.title }} cards={cards.map(({ id, front, back }) => ({ id, front, back }))} />;
}
