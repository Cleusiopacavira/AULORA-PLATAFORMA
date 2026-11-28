"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { sanitizeNext } from "@/lib/auth/safe-redirect";
import { CALLBACK_ERRORS, mapAuthError } from "@/lib/auth/errors";
import { isValidEmail, normalizeEmail } from "@/lib/auth/validation";
import { Alert } from "@/components/auth/Alert";
import { PasswordField } from "@/components/auth/PasswordField";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { TextField } from "@/components/auth/TextField";
import { Icon } from "@/components/ui/Icon";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const next = sanitizeNext(searchParams.get("next"));
  const callbackError = searchParams.get("error");
  const resetSuccess = searchParams.get("reset") === "success";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    setErrorMessage("");

    const normalizedEmail = normalizeEmail(email);

    if (!isValidEmail(normalizedEmail)) {
      setErrorMessage("Introduz um endereço de email válido.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        if (error.code === "email_not_confirmed") {
          router.push(
            `/verify-email?email=${encodeURIComponent(normalizedEmail)}&next=${encodeURIComponent(next)}`
          );
          return;
        }

        setErrorMessage(mapAuthError(error));
        setLoading(false);
        return;
      }

      router.replace(next);
      router.refresh();
    } catch (err) {
      setErrorMessage(mapAuthError(err as Error));
      setLoading(false);
    }
  }

  return (
    <AuthSplitLayout
      panel={{
        eyebrow: "O teu futuro começa aqui",
        title: "Organiza os teus estudos. Alcança os teus objetivos.",
        description: "Uma plataforma inteligente para acompanhar a tua jornada académica.",
      }}
      topRight={
        <>
          Ainda não tens conta?{" "}
          <Link href="/register" className="font-semibold text-eletrico hover:underline">
            Criar conta
          </Link>
        </>
      }
    >
      <div className="mb-8">
        <h2 className="text-3xl font-semibold tracking-tight text-noite">Bem-vindo de volta</h2>
        <p className="mt-2 text-[15px] text-slate-500">
          Entra na tua conta para continuares a tua jornada académica.
        </p>
      </div>

      <form onSubmit={handleLogin} className="space-y-5" noValidate>
        {resetSuccess && (
          <Alert variant="success">
            Palavra-passe alterada com sucesso. Entra com a nova palavra-passe.
          </Alert>
        )}

        {callbackError && !errorMessage && (
          <Alert variant="error">
            {CALLBACK_ERRORS[callbackError] ?? CALLBACK_ERRORS.auth_callback_failed}
          </Alert>
        )}

        <TextField
          id="email"
          label="Email"
          type="email"
          inputMode="email"
          required
          autoComplete="email"
          placeholder="nome@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <div>
          <PasswordField
            id="password"
            label="Palavra-passe"
            autoComplete="current-password"
            placeholder="A tua palavra-passe"
            value={password}
            onChange={setPassword}
          />
          <div className="mt-2 text-right">
            <Link href="/forgot-password" className="text-sm font-medium text-eletrico hover:underline">
              Esqueceste a palavra-passe?
            </Link>
          </div>
        </div>

        {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-eletrico text-[15px] font-semibold text-white transition hover:bg-eletrico-escuro focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-eletrico/25 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? (
            <>
              <span
                aria-hidden
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
              />
              A entrar...
            </>
          ) : (
            <>
              Entrar
              <Icon name="arrowRight" size={16} />
            </>
          )}
        </button>
      </form>
    </AuthSplitLayout>
  );
}
