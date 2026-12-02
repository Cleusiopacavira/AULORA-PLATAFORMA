import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { AI_LIMITS } from "@/lib/ai/config";
import { DEFAULT_LIMITS, parseAiChain, parseCatalog, parseLimits, type AiChain, type Catalog, type Limits } from "@/lib/platform-config";

/** Módulos que o admin pode ligar/desligar (Definições). */
export type ModuleKey = "kamba" | "review" | "mochila" | "ai" | "lab" | "research";
export type ModuleFlags = Record<ModuleKey, boolean>;
export const MODULE_KEYS: ModuleKey[] = ["kamba", "review", "mochila", "ai", "lab", "research"];

/** Porque é que algo está indisponível: manutenção (correção/reparação) ou atualização (novidades). */
export type DowntimeKind = "maintenance" | "update";
/** Aviso mostrado aos estudantes quando um módulo está desligado (SQL 18). */
export type ModuleNotice = { kind: DowntimeKind; message: string; until: string | null };

/** Definições da plataforma, alteradas no painel de admin (tabela app_settings, SQL 05 e 14). */
export type AppSettings = {
  maintenance: { enabled: boolean; message: string; kind: DowntimeKind; until: string | null };
  registrationsOpen: boolean;
  aiMessagesPerHour: number;
  modules: ModuleFlags;
  /** Modelos de AI e ordem (vazio = a ordem do código). */
  aiChain: AiChain;
  limits: Limits;
  /** Listas do onboarding (vazio = as listas do código). */
  catalog: Catalog;
  /** Admins só entram no painel com verificação em dois passos. */
  adminRequire2fa: boolean;
  /** Avisos dos módulos desligados (tipo, mensagem, previsão de regresso). */
  moduleNotices: Partial<Record<ModuleKey, ModuleNotice>>;
};

export const DEFAULT_SETTINGS: AppSettings = {
  maintenance: { enabled: false, message: "", kind: "maintenance", until: null },
  registrationsOpen: true,
  aiMessagesPerHour: AI_LIMITS.messagesPerHour,
  modules: { kamba: true, review: true, mochila: true, ai: true, lab: true, research: true },
  aiChain: {},
  limits: DEFAULT_LIMITS,
  catalog: {},
  adminRequire2fa: false,
  moduleNotices: {},
};

const isIso = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && !isNaN(new Date(v).getTime());

/** Lê os avisos por módulo, ignorando o que não for válido. */
export function parseModuleNotices(raw: unknown): Partial<Record<ModuleKey, ModuleNotice>> {
  const out: Partial<Record<ModuleKey, ModuleNotice>> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const k of MODULE_KEYS) {
    const v = (raw as Record<string, unknown>)[k] as { kind?: unknown; message?: unknown; until?: unknown } | undefined;
    if (!v || typeof v !== "object") continue;
    out[k] = {
      kind: v.kind === "update" ? "update" : "maintenance",
      message: typeof v.message === "string" ? v.message.slice(0, 300) : "",
      until: isIso(v.until) ? v.until : null,
    };
  }
  return out;
}

/** Lê as definições (uma vez por pedido). Sem a tabela ou em caso de erro, usa os valores por defeito. */
export const getAppSettings = cache(async (): Promise<AppSettings> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("app_settings").select("key, value");
    if (error || !data) return DEFAULT_SETTINGS;
    const map = new Map(data.map((r) => [r.key as string, r.value as unknown]));
    const m = map.get("maintenance") as { enabled?: unknown; message?: unknown; kind?: unknown; until?: unknown } | undefined;
    const limit = Number(map.get("ai_messages_per_hour"));
    const mods = (map.get("modules") ?? {}) as Partial<Record<ModuleKey, unknown>>;
    return {
      maintenance: {
        enabled: m?.enabled === true,
        message: typeof m?.message === "string" ? m.message : "",
        kind: m?.kind === "update" ? "update" : "maintenance",
        until: isIso(m?.until) ? m.until : null,
      },
      registrationsOpen: map.get("registrations_open") !== false,
      aiMessagesPerHour: Number.isFinite(limit) && limit >= 0 ? limit : DEFAULT_SETTINGS.aiMessagesPerHour,
      // Só um "false" explícito desliga um módulo.
      modules: Object.fromEntries(MODULE_KEYS.map((k) => [k, mods[k] !== false])) as ModuleFlags,
      aiChain: parseAiChain(map.get("ai_chain")),
      limits: parseLimits(map.get("limits")),
      catalog: parseCatalog(map.get("catalog")),
      adminRequire2fa: map.get("admin_require_2fa") === true,
      moduleNotices: parseModuleNotices(map.get("module_notices")),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
});
