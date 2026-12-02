import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { getAdminRole } from "./queries";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import { ADMIN_AREAS, type AdminArea, type AdminRole } from "./types";

export type AdminAccess =
  | {
      status: "ok";
      role: AdminRole;
      /** Áreas a que tem acesso (o servidor volta a verificar em cada função do Supabase). */
      areas: AdminArea[];
      preview: boolean;
      email: string;
      displayName: string;
      /** false enquanto o SQL 18 (hierarquia e permissões) não foi executado. */
      controlCenter: boolean;
    }
  | { status: "setup" }
  /** Admin, mas falta a verificação em dois passos: "verify" = já tem 2FA, confirma o código; "enroll" = tem de o ativar. */
  | { status: "mfa"; mode: "verify" | "enroll" };

type Me = { role: AdminRole; permissions: AdminArea[]; mfa_required: boolean };

/**
 * Confirma no servidor que quem pede é da equipa de administração. Quem não é recebe 404.
 * No modo de pré-visualização (só desenvolvimento) entra como super admin com dados de exemplo.
 * Em cache por pedido: layout, páginas e ações podem chamar sem repetir consultas.
 */
export const requireAdmin = cache(async (): Promise<AdminAccess> => {
  // Sempre por pedido (dados privados; o cliente Supabase usa a hora atual).
  await connection();
  const user = await getCurrentUser();
  if (user.preview) {
    return { status: "ok", role: "super_admin", areas: ADMIN_AREAS, preview: true, email: user.email, displayName: user.displayName, controlCenter: true };
  }
  const supabase = await createClient();

  // SQL 18: papel + áreas numa só chamada. Sem ele, usa o modelo anterior (admin/super admin com tudo).
  const meRes = await supabase.rpc("admin_me");
  let me: Me | null = null;
  let controlCenter = true;
  if (meRes.error) {
    controlCenter = false;
    const result = await getAdminRole();
    if (result.error === "setup") {
      // SQL 04 ainda não executado: só em desenvolvimento se explica o que falta.
      if (process.env.NODE_ENV !== "production") return { status: "setup" };
      notFound();
    }
    if (result.error || !result.data) notFound();
    me = { role: result.data, permissions: ADMIN_AREAS, mfa_required: false };
  } else {
    me = meRes.data as Me | null;
    if (!me?.role) notFound();
  }

  // Verificação em dois passos: quem já a ativou confirma sempre o código em cada sessão;
  // super admins (SQL 18) e, com a obrigação ligada, todos os admins têm de a ter.
  const [{ data: aal }, settings] = await Promise.all([supabase.auth.mfa.getAuthenticatorAssuranceLevel(), getAppSettings()]);
  if (aal?.currentLevel !== "aal2") {
    if (aal?.nextLevel === "aal2") return { status: "mfa", mode: "verify" };
    if (settings.adminRequire2fa || (controlCenter && me.mfa_required)) return { status: "mfa", mode: "enroll" };
  }

  // Regista a entrada no painel (uma vez por sessão; ignora se o SQL 18 faltar).
  if (controlCenter) await supabase.rpc("admin_note_session");

  const areas = me.permissions.filter((a): a is AdminArea => (ADMIN_AREAS as string[]).includes(a));
  return { status: "ok", role: me.role, areas, preview: false, email: user.email, displayName: user.displayName, controlCenter };
});

export type OkAccess = Extract<AdminAccess, { status: "ok" }>;

/** Para as páginas: exige uma área (ou super admin). Sem acesso → 404, como quem não é admin. */
export async function requireArea(area: AdminArea | "super"): Promise<OkAccess> {
  const access = await requireAdmin();
  if (access.status !== "ok") notFound();
  if (area === "super" ? access.role !== "super_admin" : !access.areas.includes(area)) notFound();
  return access;
}

export const can = (access: OkAccess, area: AdminArea | "super") => (area === "super" ? access.role === "super_admin" : access.areas.includes(area));
