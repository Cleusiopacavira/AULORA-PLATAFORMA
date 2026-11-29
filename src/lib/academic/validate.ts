/*
 * Validação dos números que chegam do browser (nunca confiar no cliente).
 * Função pura: usada pela Server Action saveAssessment e pelos testes.
 */

export type AssessmentNumbers =
  | { ok: true; weight: number; maxScore: number; score: number | null }
  | { ok: false; error: string };

/** Número finito a partir de number ou string numérica; recusa texto, vazio, NaN e Infinity. */
export function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const n = Number(value.trim());
  return Number.isFinite(n) ? n : null;
}

/**
 * Peso: maior que 0 e até 100 (aceita décimas, ex.: 12.5).
 * Nota máxima: maior que 0 e até 1000.
 * Nota: opcional; entre 0 e a nota máxima.
 */
export function validateAssessmentNumbers(input: { weight: unknown; max_score: unknown; score?: unknown }): AssessmentNumbers {
  const weight = toFiniteNumber(input.weight);
  if (weight === null || !(weight > 0 && weight <= 100)) return { ok: false, error: "O peso tem de ser maior que 0 (até 100)." };

  const maxScore = toFiniteNumber(input.max_score);
  if (maxScore === null || !(maxScore > 0 && maxScore <= 1000)) return { ok: false, error: "A nota máxima tem de ser maior que 0." };

  const hasScore = input.score !== null && input.score !== undefined && `${input.score}` !== "";
  if (!hasScore) return { ok: true, weight, maxScore, score: null };
  const score = toFiniteNumber(input.score);
  if (score === null || !(score >= 0 && score <= maxScore)) return { ok: false, error: `A nota tem de estar entre 0 e ${maxScore}.` };
  return { ok: true, weight, maxScore, score };
}
