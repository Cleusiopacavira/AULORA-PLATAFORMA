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
  title: "AULORA — Organiza o teu semestre: planner, tarefas, notas e IA",
  description:
    "A plataforma académica para estudantes universitários em Angola: organiza aulas, prazos, tarefas e notas num só lugar, com a AULORA AI a criar planos de estudo à tua medida. Gratuito.",
  keywords: [
    "AULORA",
    "plataforma académica",
    "estudantes universitários",
    "Angola",
    "planner de estudo",
    "gestão de tarefas",
    "média de notas",
    "plano de estudo",
    "assistente de estudo com IA",
    "organização académica",
  ],
  locale: "pt_AO",
};
