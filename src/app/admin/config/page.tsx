import { requireAdmin } from "@/lib/admin/access";
import { defaultChain, providerKeys } from "@/lib/ai/config";
import { getAppSettings } from "@/lib/settings";
import { INSTITUTIONS, SUBJECT_SUGGESTIONS } from "@/app/onboarding/constants";
import { ConfigForm } from "./ConfigForm";

export const metadata = { title: "Configuração" };

export default async function AdminConfigPage() {
  const access = await requireAdmin();
  if (access.status !== "ok") return null;
  const settings = await getAppSettings();

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Configuração</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Muda a AULORA sem mexer no código: modelos de AI, limites e as listas do registo. Cada alteração fica na auditoria e tem efeito no pedido seguinte.
        </p>
      </div>
      <ConfigForm
        canEdit={access.role === "super_admin" && !access.preview}
        keys={providerKeys()}
        textChain={settings.aiChain.text ?? defaultChain("text")}
        visionChain={settings.aiChain.vision ?? defaultChain("vision")}
        textIsCustom={Boolean(settings.aiChain.text)}
        visionIsCustom={Boolean(settings.aiChain.vision)}
        defaults={{ text: defaultChain("text"), vision: defaultChain("vision") }}
        limits={settings.limits}
        institutions={(settings.catalog.institutions ?? INSTITUTIONS).join("\n")}
        subjects={(settings.catalog.subjects ?? SUBJECT_SUGGESTIONS).join("\n")}
      />
    </>
  );
}
