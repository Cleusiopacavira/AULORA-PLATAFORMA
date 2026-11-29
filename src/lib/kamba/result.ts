/* Kamba — formato da resposta da AULORA AI para uma foto, e validação (a IA pode errar no formato). */

export type KambaDateKind = "test" | "task" | "event";
export type KambaDate = { kind: KambaDateKind; title: string; date: string; time: string | null };
export type KambaExercise = { question: string; solution: string };
export type KambaCard = { front: string; back: string };

export type KambaResult = {
  legible: boolean;
  title: string;
  subject_guess: string | null;
  explanation: string;
  summary: string[];
  exercises: KambaExercise[];
  cards: KambaCard[];
  dates: KambaDate[];
};

export const KAMBA_LIMITS = {
  /** Imagem enviada (base64 de JPEG já comprimido no browser). */
  maxImageBase64: 3_000_000,
  maxNoteChars: 300,
  explanationMax: 12_000,
  summaryMax: 8,
  exercisesMax: 5,
  cardsMax: 12,
  datesMax: 8,
} as const;

/**
 * Repara LaTeX estragado pelo JSON: quando o modelo escreve "\frac" ou "\theta" sem duplicar a
 * barra, o JSON lê "\f", "\t", "\b", "\r" como caracteres de controlo. Aqui voltam a ser comandos.
 */
export function fixLatex(s: string): string {
  return s
    .replace(/\f/g, "\\f")
    .replace(/\u0008/g, "\\b")
    .replace(/\t(?=[a-zA-Z])/g, "\\t")
    .replace(/\r(?=[a-zA-Z])/g, "\\r")
    .replace(/\n(?=(abla|eq|eg|ot|u|i|ewline|leq|geq|exists)\b)/g, "\\n");
}

const str = (v: unknown, max: number) =>
  typeof v === "string" ? fixLatex(v).replace(/\r\n?/g, "\n").trim().slice(0, max) : "";

/** JSON.parse tolerante a barras inválidas (ex.: "\cdot", "\int" escritos sem duplicar). */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {}
  try {
    // Duplica as barras que não começam um escape válido do JSON.
    return JSON.parse(text.replace(/\\(?!["\\/bfnrtu])/g, "\\\\").replace(/\\u(?![0-9a-fA-F]{4})/g, "\\\\u"));
  } catch {}
  return null;
}

/** Lê o JSON mesmo que venha dentro de ```json … ``` ou com texto à volta. */
function parseLoose(text: string): unknown {
  const direct = parseJson(text.trim());
  if (direct !== null) return direct;
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  return s >= 0 && e > s ? parseJson(text.slice(s, e + 1)) : null;
}

function isRealDate(key: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = new Date(`${key}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === key;
}

/**
 * Valida e limpa a resposta. `todayKey` (AAAA-MM-DD, Luanda): datas detetadas no passado
 * ou a mais de um ano são descartadas.
 */
export function sanitizeKamba(raw: unknown, todayKey: string): KambaResult | null {
  const obj = typeof raw === "string" ? parseLoose(raw) : raw;
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const o = obj as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v : []);

  const explanation = str(o.explanation, KAMBA_LIMITS.explanationMax);
  const legible = o.legible !== false && explanation.length > 0;
  const title = str(o.title, 160) || "Explicação";

  const summary = list(o.summary).map((s) => str(s, 400)).filter(Boolean).slice(0, KAMBA_LIMITS.summaryMax);

  const exercises = list(o.exercises)
    .map((e) => (e && typeof e === "object" ? { question: str((e as Record<string, unknown>).question, 1500), solution: str((e as Record<string, unknown>).solution, 3000) } : null))
    .filter((e): e is KambaExercise => !!e && !!e.question && !!e.solution)
    .slice(0, KAMBA_LIMITS.exercisesMax);

  const seen = new Set<string>();
  const cards = list(o.cards)
    .map((c) => (c && typeof c === "object" ? { front: str((c as Record<string, unknown>).front, 1000), back: str((c as Record<string, unknown>).back, 2000) } : null))
    .filter((c): c is KambaCard => {
      if (!c || !c.front || !c.back) return false;
      const k = c.front.toLocaleLowerCase("pt");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, KAMBA_LIMITS.cardsMax);

  const maxKey = (() => {
    const d = new Date(`${todayKey}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d.toISOString().slice(0, 10);
  })();
  const dates = list(o.dates)
    .map((d) => {
      if (!d || typeof d !== "object") return null;
      const r = d as Record<string, unknown>;
      const kind = (["test", "task", "event"] as const).find((k) => k === r.kind);
      const date = str(r.date, 10);
      const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(str(r.time, 5)) ? str(r.time, 5) : null;
      const t = str(r.title, 160);
      if (!kind || !t || !isRealDate(date) || date < todayKey || date > maxKey) return null;
      return { kind, title: t, date, time };
    })
    .filter((d): d is KambaDate => !!d)
    .slice(0, KAMBA_LIMITS.datesMax);

  return {
    legible,
    title,
    subject_guess: str(o.subject_guess, 120) || null,
    explanation,
    summary,
    exercises,
    cards,
    dates,
  };
}
