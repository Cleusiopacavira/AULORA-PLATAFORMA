import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { formatLongDate } from "@/lib/academic/format";
import { getStudentNotices } from "@/lib/admin/student";
import { SuspendedScreen } from "@/components/dashboard/SuspendedScreen";
import { MaintenanceScreen } from "@/components/dashboard/MaintenanceScreen";
import { MODULE_KEYS, getAppSettings } from "@/lib/settings";

async function touchActivity() {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("touch_activity");
    // Função em falta = SQL 15 por executar; outros erros ficam no registo do servidor.
    if (error && !["PGRST202", "42883"].includes(error.code ?? "")) console.error("[AULORA] touch_activity:", error.message);
  } catch {
    /* sem registo */
  }
}

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardFrame>{children}</DashboardFrame>
    </Suspense>
  );
}

// A sessão é lida aqui, dentro do <Suspense>, e validada no servidor (getUser).
async function DashboardFrame({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();

  // Configuração inicial: quem ainda não a fez e não tem disciplinas vai para o onboarding.
  // (Quem já tinha disciplinas antes de o onboarding existir entra normalmente.)
  if (!user.preview && !user.onboarded) {
    const supabase = await createClient();
    const { count } = await supabase.from("subjects").select("id", { count: "exact", head: true });
    if (!count) redirect("/onboarding");
  }
  // A data de hoje calcula-se só no pedido, nunca no prerender.
  await connection();
  const todayLabel = formatLongDate(new Date());
  // Papel de admin, suspensão e anúncios (sem efeito enquanto o SQL do painel não existir).
  const [notices, settings] = await Promise.all([
    user.preview ? Promise.resolve({ isAdmin: true, suspension: null, announcements: [] }) : getStudentNotices(),
    getAppSettings(),
    // Um registo por dia de uso (estatísticas de retenção no painel de admin). Nunca bloqueia.
    user.preview ? null : touchActivity(),
  ]);

  if (notices.suspension !== null) return <SuspendedScreen reason={notices.suspension} />;
  // Modo de manutenção: os estudantes veem um aviso; os admins continuam a entrar.
  if (settings.maintenance.enabled && !notices.isAdmin) return <MaintenanceScreen message={settings.maintenance.message} kind={settings.maintenance.kind} until={settings.maintenance.until} />;

  return (
    <DashboardShell
      displayName={user.displayName}
      email={user.email}
      todayLabel={todayLabel}
      preview={user.preview}
      isAdmin={notices.isAdmin}
      announcements={notices.announcements}
      maintenanceActive={settings.maintenance.enabled}
      offline={Object.fromEntries(
        MODULE_KEYS.filter((key) => !settings.modules[key]).map((key) => [`/dashboard/${key}`, settings.moduleNotices[key]?.kind ?? "maintenance"])
      )}
    >
      {children}
    </DashboardShell>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-nevoa">
      <p className="text-sm font-semibold text-slate-400">A carregar o teu workspace...</p>
    </div>
  );
}
