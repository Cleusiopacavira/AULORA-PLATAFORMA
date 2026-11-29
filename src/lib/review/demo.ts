import type { DeckSummary, ReviewCard, ReviewStats } from "./queries";

/* Dados de exemplo para o modo de pré-visualização (sem conta). */

export const DEMO_DECK_ID = "00000000-0000-4000-8000-00000000d001";

export const DEMO_DECKS: DeckSummary[] = [
  { id: DEMO_DECK_ID, title: "Derivadas", description: "Regras de derivação e aplicações", subject_id: null, created_at: "2026-11-20T10:00:00Z", total: 6, due: 4, fresh: 2 },
  { id: "00000000-0000-4000-8000-00000000d002", title: "Mecânica — leis de Newton", description: null, subject_id: null, created_at: "2026-11-18T10:00:00Z", total: 12, due: 0, fresh: 0 },
];

export const DEMO_STATS: ReviewStats = { dueNow: 4, reviewedToday: 8, streak: 3, totalCards: 18 };

const card = (i: number, front: string, back: string): ReviewCard => ({
  id: `00000000-0000-4000-8000-0000000c000${i}`,
  deck_id: DEMO_DECK_ID,
  front,
  back,
  ease: 2.5,
  interval_days: i % 3,
  reps: i % 3,
  lapses: 0,
  due_at: "2026-11-01T00:00:00Z",
  last_reviewed_at: null,
});

export const DEMO_CARDS: ReviewCard[] = [
  card(1, "Qual é a derivada de $x^n$?", "$n\\,x^{n-1}$"),
  card(2, "Regra do produto", "$(fg)' = f'g + fg'$"),
  card(3, "Derivada de $\\sin x$", "$\\cos x$"),
  card(4, "Derivada de $e^x$", "$e^x$"),
  card(5, "Regra da cadeia", "$(f\\circ g)'(x) = f'(g(x))\\,g'(x)$"),
  card(6, "Derivada de $\\ln x$", "$\\dfrac{1}{x}$, para $x > 0$"),
];
