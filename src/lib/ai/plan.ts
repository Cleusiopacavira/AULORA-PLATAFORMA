import { addDays, isValidDayKey } from "../academic/format.ts";

/*
 * Sessões de um plano de estudo criado pela AULORA AI, prontas para o Planner.
 * Funções puras: usadas pela rota /api/ai/plan, pela Server Action e pelos testes.
 */

export type PlanItem = {
  title: string;
  /** "AAAA-MM-DD" (fuso de Luanda). */
  date: string;
  /** "HH:MM" (fuso de Luanda). */
  start: string;
  /** "HH:MM", depois de start. */
  end: string;
  subject_id: string | null;
  description: string | null;
};

export const PLAN_LIMITS = {
  maxItems: 40,
  /** Até quantos dias no futuro se aceitam sessões. */
  maxDaysAhead: 180,
  maxTextChars: 12_000,
};

/** Heurística para mostrar o botão "Adicionar ao Planner": a resposta tem horas e dias. */
export function looksLikePlan(text: string): boolean {
  if (text.length < 80) return false;
  const hasTime = /\b\d{1,2}\s*(?::|h)\s*\d{2}\b/i.test(text);
  const hasDay =
    /\b(hoje|amanhã|dia\s+\d|segunda|terça|quarta|quinta|sexta|sábado|domingo|\d{1,2}\s*(?:de\s+)?(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez))/i.test(
      text
    );
  return hasTime && hasDay;
}

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const UUID_RE = /^[0-9a-f-]{36}$/i;

function normTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = TIME_RE.exec(value.trim().replace("h", ":"));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

function clean(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim().replace(/\s+/g, " ");
  return v ? v.slice(0, max) : null;
}

function plusOneHour(time: string): string | null {
  const [h, m] = time.split(":").map(Number);
  return h >= 23 ? null : `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Valida e normaliza uma lista de sessões vinda da IA ou do browser.
 * Descarta as inválidas, as fora do intervalo [hoje, hoje + maxDaysAhead] e os duplicados.
 */
export function sanitizePlanItems(raw: unknown, todayKey: string, subjectIds: ReadonlySet<string>): PlanItem[] {
  if (!Array.isArray(raw)) return [];
  const lastKey = addDays(todayKey, PLAN_LIMITS.maxDaysAhead);
  const seen = new Set<string>();
  const items: PlanItem[] = [];

  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;

    const title = clean(o.title, 200);
    const date = typeof o.date === "string" ? o.date.trim() : "";
    const start = normTime(o.start);
    if (!title || !isValidDayKey(date) || !start) continue;
    if (date < todayKey || date > lastKey) continue;

    let end = normTime(o.end);
    if (!end || end <= start) end = plusOneHour(start);
    if (!end) continue;

    const subject =
      typeof o.subject_id === "string" && UUID_RE.test(o.subject_id) && subjectIds.has(o.subject_id)
        ? o.subject_id
        : null;

    const key = `${date}|${start}|${title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    items.push({ title, date, start, end, subject_id: subject, description: clean(o.description, 2000) });
    if (items.length >= PLAN_LIMITS.maxItems) break;
  }

  return items.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

/** Lê o JSON devolvido pelo modelo, mesmo que venha dentro de ```json … ``` ou com texto à volta. */
export function parsePlanJson(text: string): unknown[] {
  const tryParse = (s: string) => {
    try {
      const v = JSON.parse(s);
      if (Array.isArray(v)) return v;
      if (v && typeof v === "object" && Array.isArray((v as { items?: unknown }).items)) return (v as { items: unknown[] }).items;
    } catch {}
    return null;
  };
  const direct = tryParse(text.trim());
  if (direct) return direct;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) return tryParse(text.slice(start, end + 1)) ?? [];
  return [];
}

/** "AAAA-MM-DD" + "HH:MM" em Luanda (UTC+1, sem horário de verão) → ISO UTC. */
export function luandaToIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00+01:00`).toISOString();
}
