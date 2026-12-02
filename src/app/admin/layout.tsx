import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/access";
import { AdminShell } from "@/components/admin/AdminShell";
import { getTicketCounts } from "@/lib/admin/queries";
import { getAlerts, type Alerts } from "@/lib/admin/control";
import { getAppSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: { default: "Administração", template: "%s · Admin | AULORA" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-nevoa" />}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}

async function AdminFrame({ children }: { children: ReactNode }) {
  const access = await requireAdmin(); // quem não é da equipa recebe 404
  if (access.status === "setup") return <AdminSetup />;
  if (access.status === "mfa") redirect(`/admin-2fa${access.mode === "enroll" ? "?ativar=1" : ""}`);

  let alerts: Alerts | null = null;
  if (access.preview) alerts = { tickets_open: 1, tickets_urgent: 1, ai_total_1h: 20, ai_failed_1h: 1, critical_24h: 0, critical_recent: [] };
  else if (access.controlCenter) alerts = (await getAlerts()).data;
  else if (access.areas.includes("support")) alerts = { tickets_open: (await getTicketCounts()).data?.open ?? 0 };
  const settings = await getAppSettings();

  return (
    <AdminShell
      role={access.role}
      areas={access.areas}
      preview={access.preview}
      email={access.email}
      displayName={access.displayName}
      alerts={alerts}
      maintenanceActive={settings.maintenance.enabled}
      controlCenter={access.controlCenter}
    >
      {children}
    </AdminShell>
  );
}

/** Só aparece em desenvolvimento, enquanto o SQL do painel não foi executado. */
function AdminSetup() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-nevoa p-6">
      <div className="max-w-lg rounded-2xl bg-white p-8 ring-1 ring-slate-200">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-eletrico">Configuração</p>
        <h1 className="mt-2 text-2xl font-semibold">Falta ativar o painel de admin</h1>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600">
          <li>
            Abre <code className="rounded bg-slate-100 px-1">supabase-config/sql/04_admin.sql</code> e troca o email no fim pelo da tua conta.
          </li>
          <li>No Supabase: SQL Editor → New query → cola o ficheiro → Run.</li>
          <li>Recarrega esta página.</li>
        </ol>
        <p className="mt-4 text-xs text-slate-400">Esta página só aparece em desenvolvimento. Em produção, quem não é admin vê &quot;página não encontrada&quot;.</p>
      </div>
    </main>
  );
}
