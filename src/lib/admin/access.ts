import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { getAdminRole } from "./queries";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import type { AdminRole } from "./types";

export type AdminAccess =
  | { status: "ok"; role: AdminRole; preview: boolean; email: string; displayName: string }
  | { status: "setup" }
  /** Admin, mas falta a verificação em dois passos: "verify" = já tem 2FA, confirma o código; "enroll" = tem de o ativar. */
  | { status: "mfa"; mode: "verify" | "enroll" };

/**
 * Confirma no servidor que quem pede é admin. Quem não é recebe 404 (o painel nem "existe").
 * No modo de pré-visualização (só desenvolvimento) entra como super admin com dados de exemplo.
 * Em cache por pedido: layout, páginas e ações podem chamar sem repetir consultas.
 */
export const requireAdmin = cache(async (): Promise<AdminAccess> => {
  // Sempre por pedido (dados privados; o cliente Supabase usa a hora atual).
  await connection();
  const user = await getCurrentUser();
  if (user.preview) {
    return { status: "ok", role: "super_admin", preview: true, email: user.email, displayName: user.displayName };
  }
  const result = await getAdminRole();
  if (result.error === "setup") {
    // SQL 04 ainda não executado: só em desenvolvimento se explica o que falta.
    if (process.env.NODE_ENV !== "production") return { status: "setup" };
    notFound();
  }
  if (result.error || !result.data) notFound();

  // Verificação em dois passos: quem já a ativou confirma sempre o código em cada sessão;
  // com a obrigação ligada (Segurança), quem ainda não a tem é enviado para a ativar.
  const supabase = await createClient();
  const [{ data: aal }, settings] = await Promise.all([supabase.auth.mfa.getAuthenticatorAssuranceLevel(), getAppSettings()]);
  if (aal?.currentLevel !== "aal2") {
    if (aal?.nextLevel === "aal2") return { status: "mfa", mode: "verify" };
    if (settings.adminRequire2fa) return { status: "mfa", mode: "enroll" };
  }
  return { status: "ok", role: result.data, preview: false, email: user.email, displayName: user.displayName };
});
