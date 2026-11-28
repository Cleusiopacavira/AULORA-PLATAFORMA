import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { sanitizeNext } from "@/lib/auth/safe-redirect";

const OTP_TYPES: readonly EmailOtpType[] = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
];

function isOtpType(value: string | null): value is EmailOtpType {
  return value !== null && (OTP_TYPES as readonly string[]).includes(value);
}

/**
 * Callback único para os links enviados por email.
 *
 * Suporta os dois formatos do Supabase:
 *  - ?token_hash=...&type=...  (templates personalizados, funciona noutro browser)
 *  - ?code=...                 (fluxo PKCE, requer o mesmo browser do pedido)
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
  const providerError = searchParams.get("error_code") ?? searchParams.get("error");

  const isRecovery = typeParam === "recovery";
  const defaultNext = isRecovery ? "/reset-password" : "/dashboard";
  const next = sanitizeNext(searchParams.get("next"), defaultNext);

  const failureBase = isRecovery ? "/forgot-password" : "/login";
  const fail = (reason: string) =>
    NextResponse.redirect(new URL(`${failureBase}?error=${reason}`, origin));

  if (providerError) {
    return fail(providerError === "otp_expired" ? "link_expired" : "auth_callback_failed");
  }

  const supabase = await createClient();

  if (tokenHash) {
    if (!isOtpType(typeParam)) return fail("invalid_link");

    const { error } = await supabase.auth.verifyOtp({
      type: typeParam,
      token_hash: tokenHash,
    });

    if (error) {
      return fail(error.code === "otp_expired" ? "link_expired" : "auth_callback_failed");
    }

    return NextResponse.redirect(new URL(next, origin));
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) return fail("auth_callback_failed");

    return NextResponse.redirect(new URL(next, origin));
  }

  return fail("invalid_link");
}
