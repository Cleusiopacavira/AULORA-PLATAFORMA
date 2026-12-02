import { TZ } from "@/lib/academic/constants";
import type { DowntimeKind } from "@/lib/settings";

/* Textos das páginas de indisponibilidade (manutenção ou atualização). */

export const DOWNTIME_TEXT: Record<DowntimeKind, { badge: string; title: (name: string) => string; fallback: string }> = {
  maintenance: {
    badge: "Em manutenção",
    title: (name) => `${name} está em manutenção`,
    fallback: "Estamos a corrigir e a melhorar este módulo para que funcione melhor. Os teus dados estão seguros e voltam tal como os deixaste.",
  },
  update: {
    badge: "Em atualização",
    title: (name) => `${name} está a receber uma atualização`,
    fallback: "Estamos a preparar novidades para este módulo. Quando voltar, vais encontrar melhorias — e tudo o que já tinhas continua lá.",
  },
};

const fmt = new Intl.DateTimeFormat("pt-PT", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** "Previsão de regresso: sexta-feira, 5 de dezembro, 18:00" — ou aviso se a hora já passou. */
export function etaText(until: string | null, now = new Date()): string | null {
  if (!until) return null;
  const d = new Date(until);
  if (isNaN(d.getTime())) return null;
  if (d.getTime() <= now.getTime()) return "A previsão de regresso já passou — estamos a terminar os últimos ajustes.";
  return `Previsão de regresso: ${fmt.format(d)}.`;
}
