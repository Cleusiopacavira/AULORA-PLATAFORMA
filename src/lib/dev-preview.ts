/**
 * Modo de pré-visualização do dashboard sem conta — APENAS em desenvolvimento.
 *
 * Ativa-se com AULORA_DEV_PREVIEW=1 no .env.local e só funciona com `npm run dev`.
 * Em produção (next build / Vercel) fica sempre desligado, mesmo que a variável exista.
 * A variável não tem prefixo NEXT_PUBLIC_, por isso nunca chega ao browser.
 */
export function isDevPreview(): boolean {
  return process.env.NODE_ENV === "development" && process.env.AULORA_DEV_PREVIEW === "1";
}

export const DEV_PREVIEW_USER = {
  id: "00000000-0000-0000-0000-000000000000",
  email: "demo@aulora.local",
  fullName: "Estudante Demo",
  displayName: "Estudante Demo",
  emailConfirmed: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  onboarded: true,
} as const;
