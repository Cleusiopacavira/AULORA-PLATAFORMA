"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CALLBACK_ERRORS, mapAuthError } from "@/lib/auth/errors";
import { isValidEmail, normalizeEmail } from "@/lib/auth/validation";
import { AuthCard } from "@/components/auth/AuthCard";
import { Alert } from "@/components/auth/Alert";
import { useCooldown } from "@/components/auth/useCooldown";

export function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const linkError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const cooldown = useCooldown(60);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading || cooldown.active) return;

    setError("");

    const normalizedEmail = normalizeEmail(email);

    if (!isValidEmail(normalizedEmail)) {
      setError("Introduz um endereço de email válido.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        normalizedEmail,
        { redirectTo: `${window.location.origin}/auth/callback?next=/reset-password` }
      );

      // Só mostramos erros de limite de pedidos; para o resto a resposta é neutra,
      // para não revelar se o email está registado.
      if (resetError && (resetError.status === 429 || resetError.code?.includes("rate_limit"))) {
        setError(mapAuthError(resetError));
      } else {
        setSent(true);
        cooldown.start();
      }
    } catch (err) {
      setError(mapAuthError(err as Error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard
      eyebrow="Recuperar acesso"
      title="Esqueceste a palavra-passe?"
      description="Introduz o teu email e enviamos-te um link para definires uma nova palavra-passe."
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {linkError && !sent && (
          <Alert variant="error">
            {CALLBACK_ERRORS[linkError] ?? CALLBACK_ERRORS.auth_callback_failed}
          </Alert>
        )}

        {sent && (
          <Alert variant="success">
            Se existir uma conta com este email, enviámos um link de recuperação. Verifica a
            caixa de entrada e o spam. O link expira em pouco tempo.
          </Alert>
        )}

        <div>
          <label htmlFor="email" className="mb-2 block text-sm font-semibold text-noite">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="exemplo@email.com"
            className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-eletrico focus:ring-2 focus:ring-eletrico/10"
          />
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <button
          type="submit"
          disabled={loading || cooldown.active}
          className="w-full rounded-xl bg-eletrico py-4 text-sm font-bold text-white transition hover:bg-eletrico-escuro disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading
            ? "A enviar..."
            : cooldown.active
              ? `Reenviar em ${cooldown.remaining}s`
              : sent
                ? "Enviar novamente"
                : "Enviar link de recuperação"}
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-slate-500">
        <Link href="/login" className="font-bold text-eletrico hover:underline">
          Voltar ao login
        </Link>
      </p>
    </AuthCard>
  );
}
