import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { getAppSettings } from "@/lib/settings";
import { MODULES } from "@/lib/admin/modules-meta";
import { DOWNTIME_TEXT, etaText } from "@/lib/downtime";

/* Estado da AULORA: página pública com o estado de cada módulo (só o estado — nenhum dado pessoal). */

export const metadata: Metadata = { title: "Estado da plataforma", description: "Estado dos módulos da AULORA: disponíveis, em manutenção ou em atualização." };

export default function StatusPage() {
  return (
    <main className="min-h-screen bg-nevoa px-5 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <Logo />
          <Link href="/dashboard" className="text-sm font-semibold text-eletrico hover:underline">
            Ir para o painel
          </Link>
        </div>
        <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-3xl bg-white" />}>
          <Status />
        </Suspense>
      </div>
    </main>
  );
}

async function Status() {
  await connection();
  const settings = await getAppSettings();
  const m = settings.maintenance;
  const offline = MODULES.filter((x) => x.toggle && !settings.modules[x.toggle]);
  const allOk = !m.enabled && offline.length === 0;

  return (
    <>
      <section className={`mt-8 rounded-3xl px-6 py-7 ring-1 md:px-8 ${m.enabled ? "bg-amber-50 ring-amber-200" : allOk ? "bg-white ring-slate-200" : "bg-white ring-slate-200"}`}>
        <div className="flex items-start gap-4">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${m.enabled ? "bg-amber-400 text-white" : allOk ? "bg-emerald-500 text-white" : "bg-sky-500 text-white"}`}>
            <Icon name={m.enabled ? "settings" : allOk ? "check" : "activity"} size={22} />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {m.enabled ? (m.kind === "update" ? "A AULORA está a ser atualizada" : "A AULORA está em manutenção") : allOk ? "Tudo a funcionar" : "A funcionar, com módulos em pausa"}
            </h1>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">
              {m.enabled
                ? m.message || "Voltamos daqui a pouco. Os teus dados estão seguros."
                : allOk
                  ? "Todos os módulos estão disponíveis."
                  : `${offline.length} módulo(s) em pausa temporária. O resto está disponível.`}
            </p>
            {m.enabled && etaText(m.until) && <p className="mt-2 text-sm font-medium text-noite">{etaText(m.until)}</p>}
          </div>
        </div>
      </section>

      <section className="mt-5 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
        <h2 className="border-b border-slate-100 px-6 py-4 text-sm font-semibold">Módulos</h2>
        <ul className="divide-y divide-slate-100">
          {MODULES.map((x) => {
            const off = m.enabled || (x.toggle ? !settings.modules[x.toggle] : false);
            const notice = x.toggle ? settings.moduleNotices[x.toggle] : undefined;
            const kind = m.enabled ? m.kind : (notice?.kind ?? "maintenance");
            const eta = !m.enabled && off ? etaText(notice?.until ?? null) : null;
            return (
              <li key={x.key} className="flex items-start gap-3 px-6 py-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-nevoa text-noite">
                  <Icon name={x.icon} size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{x.label}</p>
                  {off && !m.enabled && notice?.message && <p className="mt-0.5 text-xs text-slate-500">{notice.message}</p>}
                  {eta && <p className="mt-0.5 text-xs text-slate-500">{eta}</p>}
                </div>
                {off ? (
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${kind === "update" ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-700"}`}>
                    {DOWNTIME_TEXT[kind].badge}
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Disponível
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <p className="mt-4 text-center text-xs text-slate-400">Estado definido pela equipa AULORA · atualizado ao abrir a página.</p>
    </>
  );
}
