import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DEV_PREVIEW_USER, isDevPreview } from "@/lib/dev-preview";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  displayName: string;
  emailConfirmed: boolean;
  createdAt: string | null;
  /** true quando é o utilizador de demonstração do modo de pré-visualização (só dev). */
  preview: boolean;
  /** Já concluiu a configuração inicial (instituição e disciplinas). */
  onboarded: boolean;
};

/**
 * Obtém o utilizador autenticado validando o token no servidor Supabase
 * (getUser), e não apenas lendo o cookie. Deve ser chamado dentro de <Suspense>.
 * Deduplicado por pedido.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    // Sem sessão: em desenvolvimento, com AULORA_DEV_PREVIEW=1, mostra o utilizador demo.
    if (isDevPreview()) return { ...DEV_PREVIEW_USER, preview: true };
    redirect("/login");
  }

  const user = data.user;
  const metaName = user.user_metadata?.full_name;
  const fullName = typeof metaName === "string" ? metaName.trim() : "";
  const email = user.email ?? "";

  return {
    id: user.id,
    email,
    fullName,
    displayName: fullName || email.split("@")[0] || "Estudante",
    emailConfirmed: Boolean(user.email_confirmed_at),
    createdAt: user.created_at ?? null,
    preview: false,
    onboarded: user.user_metadata?.onboarded === true,
  };
});
