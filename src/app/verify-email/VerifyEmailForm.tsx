"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError } from "@/lib/auth/errors";
import { sanitizeNext } from "@/lib/auth/safe-redirect";
import { isValidEmail, normalizeEmail } from "@/lib/auth/validation";
import { AuthCard } from "@/components/auth/AuthCard";
import { Alert } from "@/components/auth/Alert";
import { useCooldown } from "@/components/auth/useCooldown";

export function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const email = normalizeEmail(searchParams.get("email") ?? "");
  const next = sanitizeNext(searchParams.get("next"));
  const hasEmail = isValidEmail(email);

  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const cooldown = useCooldown(60);

  async function handleVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    setError("");
    setMessage("");

    if (!hasEmail) {
      setError("Endereço de email não encontrado. Volta ao registo.");
      return;
    }

    // O tamanho do código é uma definição do Supabase (6 a 10 dígitos; por defeito 6).
    if (!/^\d{6,10}$/.test(token)) {
      setError("Introduz o código que recebeste por email (só números).");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      let { error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token,
        type: "email",
      });

      // Dependendo do estado da conta, o Supabase pode esperar o tipo "signup".
      if (verifyError && verifyError.code !== "over_request_rate_limit") {
        const retry = await supabase.auth.verifyOtp({ email, token, type: "signup" });
        if (!retry.error) verifyError = null;
      }

      if (verifyError) {
        setError(mapAuthError(verifyError));
        setLoading(false);
        return;
      }

      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(mapAuthError(err as Error));
      setLoading(false);
    }
  }

  async function handleResend() {
    if (resending || cooldown.active) return;

    setError("");
    setMessage("");

    if (!hasEmail) {
      setError("Não foi possível identificar o teu email.");
      return;
    }

    setResending(true);

    try {
      const supabase = createClient();

      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });

      if (resendError) {
        setError(mapAuthError(resendError));
      } else {
        setMessage("Enviámos um novo código. Pode demorar 1 a 2 minutos a chegar.");
        setToken("");
        cooldown.start();
      }
    } catch (err) {
      setError(mapAuthError(err as Error));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthCard
      eyebrow="Verificação de segurança"
      title="Confirma o teu email."
      description={
        <>
          Enviámos um código de confirmação para:
          <span className="mt-2 block break-all font-semibold text-noite">
            {hasEmail ? email : "email não indicado"}
          </span>
        </>
      }
    >
      <form onSubmit={handleVerify} className="space-y-5" noValidate>
        <div>
          <label htmlFor="token" className="mb-2 block text-sm font-semibold text-noite">
            Código de confirmação
          </label>

          <input
            id="token"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={10}
            required
            value={token}
            onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 10))}
            placeholder="000000"
            className="w-full rounded-xl border border-slate-200 px-4 py-4 text-center text-2xl font-bold tracking-[0.5em] text-noite outline-none transition focus:border-eletrico focus:ring-2 focus:ring-eletrico/10"
          />
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}

        <button
          type="submit"
          disabled={loading || token.length < 6 || !hasEmail}
          className="w-full rounded-xl bg-eletrico py-4 text-sm font-bold text-white transition hover:bg-eletrico-escuro disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "A verificar..." : "Confirmar email"}
        </button>
      </form>

      <div className="mt-6 text-center">
        <p className="text-sm text-slate-500">Não recebeste o email?</p>

        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown.active || !hasEmail}
          className="mt-2 text-sm font-bold text-eletrico hover:underline disabled:opacity-50"
        >
          {resending
            ? "A reenviar..."
            : cooldown.active
              ? `Reenviar em ${cooldown.remaining}s`
              : "Reenviar email"}
        </button>

        <p className="mt-4 text-xs leading-5 text-slate-400">
          Verifica também a pasta de spam. Se já tens conta com este email, entra ou{" "}
          <Link href="/forgot-password" className="font-semibold text-eletrico hover:underline">
            recupera a palavra-passe
          </Link>
          .
        </p>
      </div>

      <p className="mt-8 text-center text-sm text-slate-500">
        <Link href="/login" className="font-bold text-eletrico hover:underline">
          Voltar ao login
        </Link>
      </p>
    </AuthCard>
  );
}
