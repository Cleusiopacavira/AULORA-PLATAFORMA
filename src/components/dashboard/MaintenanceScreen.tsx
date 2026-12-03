import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { etaText } from "@/lib/downtime";
import { RealtimeRefresh } from "@/components/RealtimeRefresh";
import type { DowntimeKind } from "@/lib/settings";

/** Página mostrada aos estudantes quando o modo de manutenção está ligado (Painel admin → Definições). */
export function MaintenanceScreen({ message, kind = "maintenance", until = null }: { message: string; kind?: DowntimeKind; until?: string | null }) {
  const update = kind === "update";
  const eta = etaText(until);
  return (
    <main className="flex min-h-screen items-center justify-center bg-nevoa px-5 py-12">
      {/* Quando a equipa desliga a manutenção, o painel volta sozinho. */}
      <RealtimeRefresh tables={["app_settings"]} />
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center ring-1 ring-slate-200">
        <div className="flex justify-center">
          <Logo />
        </div>
        <span className={`mx-auto mt-8 flex h-14 w-14 items-center justify-center rounded-2xl ${update ? "bg-sky-50 text-sky-600" : "bg-aurora-50 text-eletrico"}`}>
          <Icon name={update ? "sparkles" : "settings"} size={26} />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">{update ? "Estamos a atualizar a AULORA" : "Estamos em manutenção"}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          {message ||
            (update
              ? "Estamos a instalar novidades. Volta daqui a pouco — os teus dados estão seguros."
              : "Estamos a melhorar a AULORA. Volta daqui a pouco — os teus dados estão seguros.")}
        </p>
        {eta && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-nevoa px-4 py-2 text-sm font-medium text-noite">
            <Icon name="clock" size={15} className="text-slate-400" /> {eta}
          </p>
        )}
        <Link href="/estado" className="mt-8 inline-flex h-11 w-full items-center justify-center rounded-xl bg-noite text-sm font-semibold text-white transition hover:bg-noite-800">
          Ver o estado da plataforma
        </Link>
        <Link href="/" className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-xl text-sm font-semibold text-slate-600 hover:bg-nevoa">
          Página inicial
        </Link>
      </div>
    </main>
  );
}
