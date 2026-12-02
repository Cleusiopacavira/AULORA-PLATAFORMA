import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { MaintenanceScreen } from "@/components/dashboard/MaintenanceScreen";
import { getAppSettings } from "@/lib/settings";

/* Ecrã de manutenção, tal como os estudantes o veem (usado na pré-visualização do painel de admin). */

export const metadata: Metadata = { title: "Manutenção", robots: { index: false, follow: false } };

export default function MaintenancePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-nevoa" />}>
      <Current />
    </Suspense>
  );
}

async function Current() {
  await connection();
  const settings = await getAppSettings();
  return <MaintenanceScreen message={settings.maintenance.message} kind={settings.maintenance.kind} until={settings.maintenance.until} />;
}
