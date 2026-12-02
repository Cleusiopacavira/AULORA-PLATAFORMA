"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Logo } from "@/components/ui/Logo";
import { Icon } from "@/components/ui/Icon";

type Mode = "loading" | "verify" | "enroll" | "error";

/**
 * 2FA dos admins com uma app autenticadora (TOTP, Supabase Auth):
 *  - já ativado → pede o código de 6 dígitos desta sessão;
 *  - por ativar → mostra o QR code, pede o primeiro código e fica ativo.
 */
export function TwoFactor({ email }: { email: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [mode, setMode] = useState<Mode>("loading");
  const [factorId, setFactorId] = useState("");
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error: listError } = await supabase.auth.mfa.listFactors();
      if (!active) return;
      if (listError) {
        setError("Não foi possível ler a verificação em dois passos. Confirma que o MFA (TOTP) está ativo no Supabase.");
        return setMode("error");
      }
      const verified = data.totp.find((f) => f.status === "verified");
      if (verified) {
        setFactorId(verified.id);
        return setMode("verify");
      }
      // Tentativas antigas por concluir ocupam o nome: apaga-as antes de começar de novo.
      for (const f of data.all.filter((x) => x.factor_type === "totp" && x.status !== "verified")) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "AULORA admin" });
      if (!active) return;
      if (enrollError || !enrolled) {
        setError("Não foi possível iniciar a ativação. Tenta recarregar a página.");
        return setMode("error");
      }
      setFactorId(enrolled.id);
      setQr(enrolled.totp.qr_code);
      setSecret(enrolled.totp.secret);
      setMode("enroll");
    })();
    return () => {
      active = false;
    };
  }, [supabase]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code) || busy) return;
    setBusy(true);
    setError("");
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (verifyError) {
      setBusy(false);
      setCode("");
      return setError("Código errado ou expirado. Usa o código que aparece agora na app.");
    }
    router.replace("/admin");
    router.refresh();
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-nevoa px-5 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 ring-1 ring-slate-200">
        <Logo />
        <span className="mt-8 flex h-12 w-12 items-center justify-center rounded-2xl bg-noite text-eletrico-claro">
          <Icon name="shield" size={22} />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Verificação em dois passos</h1>
        <p className="mt-1 text-sm text-slate-500">{email}</p>

        {mode === "loading" && <p className="mt-6 text-sm text-slate-400">A preparar…</p>}

        {mode === "enroll" && (
          <div className="mt-5 space-y-4 text-sm leading-6 text-slate-600">
            <p>
              Para entrar no painel de admin precisas de uma app autenticadora no telemóvel (Google Authenticator, Microsoft Authenticator ou Authy).
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Abre a app e escolhe adicionar conta / ler QR code.</li>
              <li>Lê este código:</li>
            </ol>
            <div className="flex justify-center rounded-2xl bg-white p-3 ring-1 ring-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {qr && <img src={qr} alt="QR code para a app autenticadora" width={180} height={180} />}
            </div>
            <p className="text-xs text-slate-500">
              Não consegues ler? Escreve esta chave na app: <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-noite">{secret}</code>
            </p>
            <p>3. Escreve o código de 6 dígitos que a app mostra:</p>
          </div>
        )}

        {mode === "verify" && <p className="mt-5 text-sm leading-6 text-slate-600">Abre a tua app autenticadora e escreve o código de 6 dígitos da AULORA.</p>}

        {(mode === "enroll" || mode === "verify") && (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              placeholder="000000"
              aria-label="Código de 6 dígitos"
              className="w-full rounded-xl border border-slate-200 px-4 py-3.5 text-center text-2xl font-bold tracking-[0.5em] outline-none focus:border-eletrico focus:ring-2 focus:ring-eletrico/10"
            />
            <button type="submit" disabled={busy || code.length !== 6} className="w-full rounded-xl bg-eletrico py-3.5 text-sm font-bold text-white transition hover:bg-eletrico-escuro disabled:opacity-60">
              {busy ? "A verificar…" : mode === "enroll" ? "Ativar e entrar" : "Entrar no painel"}
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-between text-sm">
          <a href="/dashboard" className="font-medium text-slate-500 hover:text-noite">
            Voltar à plataforma
          </a>
          <button type="button" onClick={signOut} className="font-medium text-slate-500 hover:text-noite">
            Terminar sessão
          </button>
        </div>
      </div>
    </main>
  );
}
