import { TZ } from "./constants.ts";

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "AAAA-MM-DD" no fuso de Luanda. */
export function dayKey(date: Date | string): string {
  return dayKeyFmt.format(typeof date === "string" ? new Date(date) : date);
}

/** Converte "AAAA-MM-DD" num Date ao meio-dia UTC (seguro para aritmética de dias). */
export function keyToDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function addDays(key: string, days: number): string {
  const d = keyToDate(key);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Segunda-feira da semana que contém o dia indicado. */
export function startOfWeek(key: string): string {
  const day = keyToDate(key).getUTCDay(); // 0 = domingo
  return addDays(key, day === 0 ? -6 : 1 - day);
}

export function isValidDayKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(keyToDate(value).getTime());
}

const timeFmt = new Intl.DateTimeFormat("pt-PT", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
// O pt-PT formata "day + month: short" como "23/11"; queremos "23 nov".
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const longDateFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: TZ,
  weekday: "long",
  day: "numeric",
  month: "long",
});
const weekdayFmt = new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC", weekday: "short" });

export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
export const formatShortDate = (iso: string) => formatKeyDayMonth(dayKey(iso));
export const formatLongDate = (iso: string | Date) =>
  longDateFmt.format(typeof iso === "string" ? new Date(iso) : iso);

/** Para chaves "AAAA-MM-DD" (sem hora). */
export const formatKeyWeekday = (key: string) => weekdayFmt.format(keyToDate(key)).replace(".", "");
export function formatKeyDayMonth(key: string): string {
  const [, m, d] = key.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** True se a hora (no fuso de Luanda) for exatamente 23:59 — usado para prazos "sem hora". */
export function isEndOfDay(iso: string): boolean {
  return formatTime(iso) === "23:59";
}

/** Rótulo de prazo relativo a hoje: "Hoje, 14:00", "Amanhã", "Atrasada 2 dias", "12 dez". */
export function dueLabel(iso: string, todayKey: string): { text: string; tone: "overdue" | "today" | "soon" | "later" } {
  const key = dayKey(iso);
  const diff = Math.round((keyToDate(key).getTime() - keyToDate(todayKey).getTime()) / 86_400_000);
  const time = isEndOfDay(iso) ? "" : `, ${formatTime(iso)}`;

  if (diff < 0) {
    const n = Math.abs(diff);
    return { text: `Atrasada ${n} ${n === 1 ? "dia" : "dias"}`, tone: "overdue" };
  }
  if (diff === 0) return { text: `Hoje${time}`, tone: "today" };
  if (diff === 1) return { text: `Amanhã${time}`, tone: "soon" };
  if (diff < 7) return { text: `${formatKeyWeekday(key)}${time}`, tone: "soon" };
  return { text: formatShortDate(iso), tone: "later" };
}

/**
 * Valor para <input type="datetime-local"> a partir de um ISO, no fuso do browser.
 * Usar só no cliente (depende do fuso local).
 */
export function toLocalInput(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** Converte data + hora locais (do browser) para ISO UTC. Usar só no cliente. */
export function fromLocalInput(date: string, time: string): string | null {
  if (!date) return null;
  const d = new Date(`${date}T${time || "23:59"}`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}
