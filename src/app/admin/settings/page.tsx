import { requireAdmin } from "@/lib/admin/access";
import { getAppSettings } from "@/lib/settings";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "Definições" };

export default async function AdminSettingsPage() {
  const access = await requireAdmin();
  if (access.status !== "ok") return null;
  const settings = await getAppSettings();

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Definições</h1>
        <p className="mt-1.5 text-sm text-slate-500">Controla o funcionamento da plataforma sem mexer no código. Cada alteração fica na auditoria.</p>
      </div>
      <SettingsForm initial={settings} canEdit={access.role === "super_admin"} />
    </>
  );
}
