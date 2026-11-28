import type { Assessment } from "./constants";

/** Nota normalizada para a escala indicada (por defeito 0–20). */
export function normalize(score: number, max: number, scale = 20): number {
  return max > 0 ? (score / max) * scale : 0;
}

/**
 * Média ponderada de uma disciplina, só com avaliações já classificadas.
 * Devolve null se ainda não houver notas.
 */
export function subjectAverage(assessments: Assessment[], scale = 20): number | null {
  let total = 0;
  let weights = 0;
  for (const a of assessments) {
    if (!a.grade) continue;
    const w = a.weight > 0 ? a.weight : 1;
    total += normalize(a.grade.score, a.grade.max_score, scale) * w;
    weights += w;
  }
  return weights > 0 ? total / weights : null;
}

/** Média geral: média simples das médias das disciplinas com notas. */
export function overallAverage(averages: (number | null)[]): number | null {
  const valid = averages.filter((v): v is number => v !== null);
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
}

export function formatGrade(value: number | null, digits = 1): string {
  return value === null ? "—" : value.toLocaleString("pt-PT", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/**
 * Nota necessária numa avaliação ainda sem nota para a média da disciplina chegar a `target`,
 * com as mesmas regras de subjectAverage (média ponderada só das avaliações com nota).
 * Devolve null se não houver nada a calcular; o valor pode ser ≤ 0 (já garantido) ou > scale (impossível).
 */
export function requiredGrade(
  assessments: Assessment[],
  newWeight: number,
  target: number,
  scale = 20
): number | null {
  const w2 = newWeight > 0 ? newWeight : 1;
  let total = 0;
  let weights = 0;
  for (const a of assessments) {
    if (!a.grade) continue;
    const w = a.weight > 0 ? a.weight : 1;
    total += normalize(a.grade.score, a.grade.max_score, scale) * w;
    weights += w;
  }
  if (weights === 0) return target; // sem notas ainda: basta tirar a nota-objetivo
  return (target * (weights + w2) - total) / w2;
}
