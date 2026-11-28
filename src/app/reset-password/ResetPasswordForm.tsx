"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError } from "@/lib/auth/errors";
import { evaluatePassword } from "@/lib/auth/validation";
import { AuthCard } from "@/components/auth/AuthCard";
import { Alert } from "@/components/auth/Alert";
import { PasswordField } from "@/components/auth/PasswordField";

type SessionState = "checking" | "valid" | "invalid";

export function ResetPasswordForm() {
  const router = useRouter();

  const [sessionState, setSessionState] = useState<SessionState>("checking");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // A página só funciona com a sessão de recuperação criada pelo /auth/callback.
  useEffect(() => {
    let active = true;

    createClient()
      .auth.getUser()
      .then(({ data, error: userError }) => {
        if (!active) return;
        setSessionState(!userError && data.user ? "valid" : "invalid");
      })
      .catch(() => active && setSessionState("invalid"));

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    setError("");

    const strength = evaluatePassword(password);
    if (strength.errors.length > 0) {
      setError(strength.errors[0]);
      return;
    }

    if (password !== confirmPassword) {
      setError("As palavras-passe não coincidem.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      const { error: updateError } = await supabase.auth.updateUser({ password });

      if (updateError) {
        setError(mapAuthError(updateError));
        setLoading(false);
        return;
      }

      // Termina a sessão de recuperação: o estudante entra com a nova palavra-passe.
      await supabase.auth.signOut();

      router.replace("/login?reset=success");
      router.refresh();
    } catch (err) {
      setError(mapAuthError(err as Error));
      setLoading(false);
    }
  }

  if (sessionState === "checking") {
    return (
      <AuthCard eyebrow="Recuperar acesso" title="A validar o link...">
        <p className="text-sm text-slate-500">Um momento.</p>
      </AuthCard>
    );
  }

  if (sessionState === "invalid") {
    return (
      <AuthCard
        eyebrow="Recuperar acesso"
        title="Link inválido ou expirado."
        description="Não foi possível validar a tua sessão de recuperação. Pede um novo link."
      >
        <Link
          href="/forgot-password"
          className="block w-full rounded-xl bg-eletrico py-4 text-center text-sm font-bold text-white transition hover:bg-eletrico-escuro"
        >
          Pedir novo link
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      eyebrow="Recuperar acesso"
      title="Define a nova palavra-passe."
      description="Escolhe uma palavra-passe segura que não uses noutros sítios."
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <PasswordField
          id="password"
          label="Nova palavra-passe"
          autoComplete="new-password"
          placeholder="Mínimo de 8 caracteres, com letras e números"
          value={password}
          onChange={setPassword}
          showStrength
        />

        <PasswordField
          id="confirmPassword"
          label="Confirmar nova palavra-passe"
          autoComplete="new-password"
          placeholder="Repete a palavra-passe"
          value={confirmPassword}
          onChange={setConfirmPassword}
        />

        {error && <Alert variant="error">{error}</Alert>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-eletrico py-4 text-sm font-bold text-white transition hover:bg-eletrico-escuro disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "A guardar..." : "Guardar nova palavra-passe"}
        </button>
      </form>
    </AuthCard>
  );
}
