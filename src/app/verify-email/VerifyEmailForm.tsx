"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError } from "@/lib/auth/errors";
import { sanitizeNext } from "@/lib/auth/safe-redirect";
import { isValidEmail, normalizeEmail } from "@/lib/auth/validation";
import { AuthCard } from "@/components/auth/AuthCard";
import { Alert } from "@/components/auth/Alert";
import { useCooldown } from "@/components/auth/useCooldown";
import { Icon } from "@/components/ui/Icon";

/** Atalho para abrir a caixa de correio mais comum do domínio do email. */
function inboxFor(email: string): { label: string; href: string } | null {
  const domain = email.split("@")[1] ?? "";
  if (/^(gmail|googlemail)\.com$/.test(domain)) return { label: "Abrir o Gmail", href: "https://mail.google.com/" };
  if (/^(outlook|hotmail|live|msn)\.[a-z.]+$/.test(domain)) return { label: "Abrir o Outlook", href: "https://outlook.live.com/mail/0/" };
  if (/^(yahoo|ymail)\.[a-z.]+$/.test(domain)) return { label: "Abrir o Yahoo Mail", href: "https://mail.yahoo.com/" };
  if (/^(icloud|me|mac)\.com$/.test(domain)) return { label: "Abrir o iCloud Mail", href: "https://www.icloud.com/mail" };
  return null;
}

/**
 * Depois do registo: "Verifica o teu email". O estudante confirma carregando no botão do email
 * (link para /auth/callback). Se confirmar neste mesmo browser, esta página entra sozinha.
 */
export function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const email = normalizeEmail(searchParams.get("email") ?? "");
  const next = sanitizeNext(searchParams.get("next"));
  const hasEmail = isValidEmail(email);
  const inbox = hasEmail ? inboxFor(email) : null;

  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const cooldown = useCooldown(60);

  // Confirmou noutro separador deste browser? Entra sozinho (verifica a cada 4 s, durante 15 min).
  useEffect(() => {
    const supabase = createClient();
    let stopped = false;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (stopped || Date.now() - started > 15 * 60_000) return clearInterval(timer);
      const { data } = await supabase.auth.getUser();
      if (data.user?.email_confirmed_at) {
        clearInterval(timer);
        router.replace(next);
        router.refresh();
      }
    }, 4000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [router, next]);

  async function handleResend() {
    if (resending || cooldown.active) return;
    setError("");
    setMessage("");
    if (!hasEmail) {
      setError("Não foi possível identificar o teu email. Volta ao registo.");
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
      if (resendError) setError(mapAuthError(resendError));
      else {
        setMessage("Enviámos um novo email. Pode demorar 1 a 2 minutos a chegar.");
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
      eyebrow="Falta só um passo"
      title="Verifica o teu email."
      description={
        <>
          Enviámos um link de confirmação para
          <span className="mt-2 block break-all font-semibold text-noite">{hasEmail ? email : "o teu email"}</span>
        </>
      }
    >
      <div className="flex items-start gap-3 rounded-2xl bg-nevoa p-4 text-sm leading-6 text-slate-600">
        <Icon name="mail" size={20} className="mt-0.5 shrink-0 text-eletrico" />
        <p>
          Abre o email da AULORA e carrega em <b className="text-noite">Confirmar a minha conta</b>. Entras logo a seguir.
        </p>
      </div>

      {inbox && (
        <a
          href={inbox.href}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-eletrico py-4 text-sm font-bold text-white transition hover:bg-eletrico-escuro"
        >
          {inbox.label} <Icon name="arrowRight" size={16} />
        </a>
      )}

      <div className="mt-5 space-y-3">
        {error && <Alert variant="error">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}
      </div>

      <div className="mt-6 text-center">
        <p className="text-sm text-slate-500">Não recebeste? Vê também o spam ou</p>
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown.active || !hasEmail}
          className="mt-1 text-sm font-bold text-eletrico hover:underline disabled:opacity-50"
        >
          {resending ? "A reenviar..." : cooldown.active ? `Reenviar em ${cooldown.remaining}s` : "Reenviar o email"}
        </button>
      </div>

      <p className="mt-8 text-center text-sm text-slate-500">
        Email errado?{" "}
        <Link href="/register" className="font-bold text-eletrico hover:underline">
          Criar conta de novo
        </Link>
        {" · "}
        <Link href="/login" className="font-bold text-eletrico hover:underline">
          Entrar
        </Link>
      </p>
    </AuthCard>
  );
}
