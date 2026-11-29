import type { ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Icon } from "@/components/ui/Icon";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings, type ModuleKey } from "@/lib/settings";
import { isDevPreview } from "@/lib/dev-preview";

const NAMES: Record<ModuleKey, string> = { kamba: "O Kamba", review: "A Revisão", mochila: "A Mochila", ai: "A AULORA AI" };

/**
 * Bloqueia uma secção do painel quando o admin desliga o módulo (Definições).
 * Os admins continuam a ver a secção, com um aviso, para poderem testar.
 */
export async function ModuleGate({ module, children }: { module: ModuleKey; children: ReactNode }) {
  await connection();
  const settings = await getAppSettings();
  if (settings.modules[module]) return <>{children}</>;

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
          <Icon name="alert" size={16} /> {NAMES[module]} está desligad{module === "kamba" ? "o" : "a"} para os estudantes. Tu vês porque és administrador.
          <Link href="/admin/settings" className="font-semibold underline underline-offset-2">
            Ligar
          </Link>
        </p>
        {children}
      </>
    );
  }

  return (
    <div className="flex flex-col items-center rounded-3xl bg-white px-6 py-16 text-center ring-1 ring-slate-200/80">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-nevoa text-slate-500">
        <Icon name="settings" size={24} />
      </span>
      <h1 className="mt-5 text-xl font-semibold">{NAMES[module]} está temporariamente indisponível</h1>
      <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Estamos a fazer ajustes. Os teus dados estão seguros — volta daqui a pouco.</p>
      <Link href="/dashboard" className="mt-6 inline-flex h-10 items-center rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800">
        Voltar ao início
      </Link>
    </div>
  );
}
