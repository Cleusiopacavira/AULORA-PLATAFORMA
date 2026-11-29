/*
 * Repetição espaçada (variante simples do SM-2).
 * Respostas: 1 = Errei, 2 = Difícil, 3 = Bem, 4 = Fácil.
 * Cartões com dias de intervalo ficam disponíveis à meia-noite (Luanda) do dia marcado.
 * Se houver um teste marcado na disciplina, o cartão volta sempre antes do teste.
 */

export type Rating = 1 | 2 | 3 | 4;

export type CardState = {
  ease: number;
  interval_days: number;
  reps: number;
  lapses: number;
};

export type Scheduled = CardState & { due_at: string };

export const RATINGS: { value: Rating; label: string; key: string }[] = [
  { value: 1, label: "Errei", key: "1" },
  { value: 2, label: "Difícil", key: "2" },
  { value: 3, label: "Bem", key: "3" },
  { value: 4, label: "Fácil", key: "4" },
];

export const MIN_EASE = 1.3;
export const MAX_EASE = 3.0;
export const MAX_INTERVAL = 365;
/** Depois de errar, o cartão volta dentro de 10 minutos. */
export const RELEARN_MINUTES = 10;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

/** "AAAA-MM-DD" em Luanda (UTC+1, sem horário de verão). */
function luandaKey(date: Date) {
  return new Date(date.getTime() + 3_600_000).toISOString().slice(0, 10);
}
function addDaysKey(key: string, days: number) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const luandaMidnightIso = (key: string) => new Date(`${key}T00:00:00+01:00`).toISOString();

/** Intervalo em dias que cada resposta daria (para mostrar nos botões e para agendar). */
export function nextInterval(card: CardState, rating: Rating): number {
  if (rating === 1) return 0;
  const ease = clamp(card.ease, MIN_EASE, MAX_EASE);
  let days: number;
  if (card.reps === 0) days = rating === 4 ? 3 : 1;
  else if (card.reps === 1) days = rating === 2 ? 2 : rating === 3 ? 3 : 5;
  else {
    const base = Math.max(1, card.interval_days);
    days =
      rating === 2 ? Math.max(base + 1, Math.round(base * 1.2))
      : rating === 3 ? Math.max(base + 1, Math.round(base * ease))
      : Math.max(base + 2, Math.round(base * ease * 1.3));
  }
  return clamp(days, 1, MAX_INTERVAL);
}

/**
 * Novo estado do cartão depois de uma resposta.
 * `nextTestKey`: data (AAAA-MM-DD) do próximo teste da disciplina, se houver.
 */
export function schedule(card: CardState, rating: Rating, now: Date, nextTestKey?: string | null): Scheduled {
  const ease = clamp(card.ease, MIN_EASE, MAX_EASE);

  if (rating === 1) {
    return {
      ease: round2(clamp(ease - 0.2, MIN_EASE, MAX_EASE)),
      interval_days: 0,
      reps: 0,
      lapses: card.lapses + 1,
      due_at: new Date(now.getTime() + RELEARN_MINUTES * 60_000).toISOString(),
    };
  }

  let days = nextInterval(card, rating);
  const todayKey = luandaKey(now);

  // Antes de um teste: o cartão volta, no máximo, na véspera (ou no próprio dia, se o teste for amanhã).
  if (nextTestKey && nextTestKey > todayKey) {
    const cap = Math.max(1, daysBetween(todayKey, nextTestKey) - 1);
    days = Math.min(days, cap);
  }

  const easeDelta = rating === 2 ? -0.15 : rating === 4 ? 0.15 : 0;
  return {
    ease: round2(clamp(ease + easeDelta, MIN_EASE, MAX_EASE)),
    interval_days: days,
    reps: card.reps + 1,
    lapses: card.lapses,
    due_at: luandaMidnightIso(addDaysKey(todayKey, days)),
  };
}

/** Texto curto do intervalo: "10 min", "1 dia", "3 dias", "2 meses". */
export function intervalLabel(days: number): string {
  if (days <= 0) return `${RELEARN_MINUTES} min`;
  if (days === 1) return "1 dia";
  if (days < 30) return `${days} dias`;
  const months = Math.round(days / 30);
  return months <= 1 ? "1 mês" : `${months} meses`;
}

/** Sequência de dias seguidos com revisões, a terminar hoje ou ontem. `days`: chaves AAAA-MM-DD. */
export function studyStreak(days: Iterable<string>, now: Date): number {
  const set = new Set(days);
  const today = luandaKey(now);
  let key = set.has(today) ? today : addDaysKey(today, -1);
  let streak = 0;
  while (set.has(key)) {
    streak++;
    key = addDaysKey(key, -1);
  }
  return streak;
}
