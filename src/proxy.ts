import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { MISSING_ENV_MESSAGE, readSupabaseEnv } from "@/lib/supabase/env";
import { isDevPreview } from "@/lib/dev-preview";
import { SUPABASE_COOKIE_OPTIONS } from "@/lib/supabase/cookies";

/** Áreas que exigem sessão. Qualquer subcaminho é protegido. */
const PRIVATE_PREFIXES = ["/dashboard", "/admin", "/admin-2fa", "/onboarding"];

/** Páginas que fazem sentido apenas para visitantes sem sessão. */
const GUEST_ONLY_PATHS = ["/login", "/register", "/forgot-password"];

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const env = readSupabaseEnv();
  if (!env) {
    // Sem configuração, as páginas públicas continuam a abrir; as que precisam do
    // Supabase mostram o erro com instruções.
    console.error(`[AULORA] ${MISSING_ENV_MESSAGE}`);
    return response;
  }

  const supabase = createServerClient(
    env.url,
    env.key,
    {
      cookieOptions: SUPABASE_COOKIE_OPTIONS,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({ request });

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  // getClaims() valida a assinatura do JWT e renova a sessão quando necessário.
  // Esta verificação serve apenas para encaminhar rotas: as operações sensíveis
  // validam o utilizador no servidor (getUser) e a base de dados aplica RLS.
  const { data, error } = await supabase.auth.getClaims();
  const hasSession = !error && !!data?.claims;

  const pathname = request.nextUrl.pathname;

  const redirectWithCookies = (url: URL) => {
    const redirectResponse = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  };

  const isPrivate = PRIVATE_PREFIXES.some((p) => matchesPrefix(pathname, p));
  const isGuestOnly = GUEST_ONLY_PATHS.includes(pathname);

  // Em desenvolvimento, AULORA_DEV_PREVIEW=1 deixa abrir o dashboard sem conta.
  if (isPrivate && !hasSession && !isDevPreview()) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return redirectWithCookies(url);
  }

  if (isGuestOnly && hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return redirectWithCookies(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
