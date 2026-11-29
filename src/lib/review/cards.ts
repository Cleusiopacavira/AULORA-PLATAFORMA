/* Validação de cartões (vindos da IA ou do formulário) e construção do quiz. */

export const REVIEW_LIMITS = {
  frontMax: 1000,
  backMax: 2000,
  deckTitleMax: 120,
  cardsPerDeck: 500,
  decksPerUser: 100,
  /** Cartões por pedido à IA. */
  generateMax: 25,
  generateMin: 3,
  /** Texto de apontamentos enviado à IA. */
  sourceMaxChars: 12_000,
  addBatchMax: 50,
} as const;

export type CardDraft = { front: string; back: string };

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "";

/** Aceita {cards:[...]}, [...] ou JSON dentro de texto. Devolve cartões válidos, sem repetidos. */
export function sanitizeCards(raw: unknown, max: number = REVIEW_LIMITS.generateMax): CardDraft[] {
  let list: unknown = raw;
  if (typeof raw === "string") list = parseJsonLoose(raw);
  if (list && typeof list === "object" && !Array.isArray(list)) list = (list as { cards?: unknown }).cards;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: CardDraft[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const front = clean((item as Record<string, unknown>).front ?? (item as Record<string, unknown>).question, REVIEW_LIMITS.frontMax);
    const back = clean((item as Record<string, unknown>).back ?? (item as Record<string, unknown>).answer, REVIEW_LIMITS.backMax);
    if (!front || !back) continue;
    const key = front.toLocaleLowerCase("pt");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ front, back });
    if (out.length >= max) break;
  }
  return out;
}

function parseJsonLoose(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {}
  for (const [open, close] of [["{", "}"], ["[", "]"]] as const) {
    const s = t.indexOf(open);
    const e = t.lastIndexOf(close);
    if (s >= 0 && e > s) {
      try {
        return JSON.parse(t.slice(s, e + 1));
      } catch {}
    }
  }
  return null;
}

/* ---------------- quiz ---------------- */

export type QuizQuestion = { cardId: string; prompt: string; options: string[]; answer: number };

/** Gerador pseudo-aleatório com semente (para testes reproduzíveis). */
export function seededRandom(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4_294_967_296;
  };
}

function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Perguntas de escolha múltipla: a frente do cartão é a pergunta; as opções erradas são
 * versos de outros cartões do mesmo baralho. Precisa de pelo menos 4 respostas diferentes.
 */
export function buildQuiz(cards: { id: string; front: string; back: string }[], count: number, rnd: () => number = Math.random): QuizQuestion[] {
  const distinctBacks = [...new Map(cards.map((c) => [c.back.trim().toLocaleLowerCase("pt"), c.back])).values()];
  if (distinctBacks.length < 4) return [];
  return shuffle(cards, rnd)
    .slice(0, count)
    .map((card) => {
      const wrong = shuffle(
        distinctBacks.filter((b) => b.trim().toLocaleLowerCase("pt") !== card.back.trim().toLocaleLowerCase("pt")),
        rnd
      ).slice(0, 3);
      const options = shuffle([card.back, ...wrong], rnd);
      return { cardId: card.id, prompt: card.front, options, answer: options.indexOf(card.back) };
    });
}

export const MIN_QUIZ_CARDS = 4;
