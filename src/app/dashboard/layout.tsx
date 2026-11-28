import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { formatLongDate } from "@/lib/academic/format";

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
  // A data de hoje calcula-se só no pedido, nunca no prerender.
  await connection();
  const todayLabel = formatLongDate(new Date());

  return (
    <DashboardShell displayName={user.displayName} email={user.email} todayLabel={todayLabel} preview={user.preview}>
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
