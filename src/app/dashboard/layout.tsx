import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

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

  return (
    <DashboardShell displayName={user.displayName} email={user.email} preview={user.preview}>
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
