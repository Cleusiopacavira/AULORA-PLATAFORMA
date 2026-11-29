import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { AI_LIMITS } from "@/lib/ai/config";

/** Módulos que o admin pode ligar/desligar (Definições). */
export type ModuleKey = "kamba" | "review" | "mochila" | "ai";
export type ModuleFlags = Record<ModuleKey, boolean>;
export const MODULE_KEYS: ModuleKey[] = ["kamba", "review", "mochila", "ai"];

/** Definições da plataforma, alteradas no painel de admin (tabela app_settings, SQL 05 e 14). */
export type AppSettings = {
  maintenance: { enabled: boolean; message: string };
  registrationsOpen: boolean;
  aiMessagesPerHour: number;
  modules: ModuleFlags;
};

export const DEFAULT_SETTINGS: AppSettings = {
  maintenance: { enabled: false, message: "" },
  registrationsOpen: true,
  aiMessagesPerHour: AI_LIMITS.messagesPerHour,
  modules: { kamba: true, review: true, mochila: true, ai: true },
};

/** Lê as definições (uma vez por pedido). Sem a tabela ou em caso de erro, usa os valores por defeito. */
export const getAppSettings = cache(async (): Promise<AppSettings> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("app_settings").select("key, value");
    if (error || !data) return DEFAULT_SETTINGS;
    const map = new Map(data.map((r) => [r.key as string, r.value as unknown]));
    const m = map.get("maintenance") as { enabled?: unknown; message?: unknown } | undefined;
    const limit = Number(map.get("ai_messages_per_hour"));
    const mods = (map.get("modules") ?? {}) as Partial<Record<ModuleKey, unknown>>;
    return {
      maintenance: {
        enabled: m?.enabled === true,
        message: typeof m?.message === "string" ? m.message : "",
      },
      registrationsOpen: map.get("registrations_open") !== false,
      aiMessagesPerHour: Number.isFinite(limit) && limit >= 0 ? limit : DEFAULT_SETTINGS.aiMessagesPerHour,
      // Só um "false" explícito desliga um módulo.
      modules: Object.fromEntries(MODULE_KEYS.map((k) => [k, mods[k] !== false])) as ModuleFlags,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
});
