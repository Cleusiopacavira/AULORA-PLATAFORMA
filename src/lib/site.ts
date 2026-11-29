/**
 * Endereço público do site, usado no SEO (links canónicos, sitemap, Open Graph).
 * Ordem: NEXT_PUBLIC_SITE_URL (domínio próprio) → domínio de produção da Vercel → localhost.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit && !explicit.includes("<")) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export const SITE_URL = resolveSiteUrl();

export const SITE = {
  name: "AULORA",
  title: "AULORA — Tira foto ao quadro e percebe tudo | Estudo com IA",
  description:
    "A plataforma de estudo dos universitários em Angola: o Kamba explica a matéria a partir de uma foto do quadro, cria exercícios e cartões de revisão, e organiza aulas, testes e prazos com lembretes. Gratuito.",
  keywords: [
    "AULORA",
    "plataforma académica",
    "estudantes universitários",
    "Angola",
    "planner de estudo",
    "gestão de tarefas",
    "explicação com IA",
    "foto do quadro",
    "flashcards",
    "plano de estudo",
    "assistente de estudo com IA",
    "organização académica",
  ],
  locale: "pt_AO",
};
