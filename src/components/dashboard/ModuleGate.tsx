import type { ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Icon } from "@/components/ui/Icon";
import { createClient } from "@/lib/supabase/server";
import { MODULE_KEYS, getAppSettings, type ModuleKey } from "@/lib/settings";
import { isDevPreview } from "@/lib/dev-preview";
import { DOWNTIME_TEXT } from "@/lib/downtime";
import { ModuleOffline } from "./ModuleOffline";

const NAMES: Record<ModuleKey, string> = { kamba: "O Kamba", review: "A Revisão", mochila: "A Mochila", ai: "A AULORA AI", lab: "O AULORA Lab", research: "O AULORA Research" };

/**
 * Bloqueia uma secção do painel quando o admin desliga o módulo (Definições).
 * Os estudantes veem a página de manutenção/atualização; os admins continuam a ver a secção,
 * com um aviso e o link para ver o que os estudantes veem.
 */
export async function ModuleGate({ module, children }: { module: ModuleKey; children: ReactNode }) {
  await connection();
  const settings = await getAppSettings();
  if (settings.modules[module]) return <>{children}</>;
  const notice = settings.moduleNotices[module];

  let isAdmin = isDevPreview();
  if (!isAdmin) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("is_admin");
    isAdmin = data === true;
  }

  if (isAdmin) {
    return (
      <>
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="alert" size={16} /> {NAMES[module]} está desligad{NAMES[module].startsWith("O ") ? "o" : "a"} para os estudantes ({DOWNTIME_TEXT[notice?.kind ?? "maintenance"].badge.toLowerCase()}). Tu vês porque és da equipa.
          <Link href={`/estado/${module}`} className="font-semibold underline underline-offset-2">
            Ver o que os estudantes veem
          </Link>
          <Link href="/admin/settings" className="font-semibold underline underline-offset-2">
            Gerir
          </Link>
        </p>
        {children}
      </>
    );
  }

  return <ModuleOffline module={module} notice={notice} available={MODULE_KEYS.filter((k) => settings.modules[k])} />;
}
