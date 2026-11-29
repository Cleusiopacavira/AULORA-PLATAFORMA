/**
 * Atributos dos cookies de sessão do Supabase.
 * - Secure em produção (só viajam por HTTPS); em localhost sem HTTPS o browser recusaria o cookie.
 * - SameSite=Lax: não são enviados em pedidos POST vindos de outros sites (CSRF).
 * - HttpOnly fica desligado de propósito: o cliente Supabase do browser precisa de ler a sessão
 *   (decisão do @supabase/ssr). A proteção contra roubo por XSS é a Content-Security-Policy.
 */
export const SUPABASE_COOKIE_OPTIONS = {
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
};
