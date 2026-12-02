"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { createClient } from "@/lib/supabase/client";

/*
 * Feedback do painel: toasts, confirmação de ações destrutivas e reautenticação (2FA) para
 * operações de risco. A segurança real está no servidor; isto só evita enganos e pede o código.
 */

type Toast = { id: number; tone: "ok" | "error"; text: string };
type ConfirmOpts = { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean; requireText?: string };
export type ActionLike = { ok: true } | { ok: false; error: string; reauth?: boolean };

type Ctx = {
  toast: (text: string, tone?: "ok" | "error") => void;
  confirm: (opts: ConfirmOpts) => Promise<boolean>;
  /** Corre uma ação; se o servidor pedir reautenticação, pede o código 2FA e repete uma vez. */
  critical: <T extends ActionLike>(fn: () => Promise<T>) => Promise<T>;
};

const FeedbackContext = createContext<Ctx | null>(null);

export function useAdminFeedback(): Ctx {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error("useAdminFeedback fora do AdminFeedbackProvider");
  return ctx;
}

export function AdminFeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [reauthState, setReauthState] = useState<{ resolve: (v: boolean) => void } | null>(null);
  const seq = useRef(0);

  const toast = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-3), { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 7000 : 4000);
  }, []);

  const confirm = useCallback((opts: ConfirmOpts) => new Promise<boolean>((resolve) => setConfirmState({ ...opts, resolve })), []);
  const askReauth = useCallback(() => new Promise<boolean>((resolve) => setReauthState({ resolve })), []);

  const critical = useCallback(
    async <T extends ActionLike>(fn: () => Promise<T>): Promise<T> => {
      const first = await fn();
      if (first.ok || !first.reauth) return first;
      const verified = await askReauth();
      if (!verified) return first;
      return fn();
    },
    [askReauth]
  );

  const value = useMemo(() => ({ toast, confirm, critical }), [toast, confirm, critical]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(92vw,380px)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm shadow-lg ring-1 ${
              t.tone === "error" ? "bg-white text-red-700 ring-red-200" : "bg-noite text-white ring-noite"
            }`}
          >
            <Icon name={t.tone === "error" ? "alert" : "check"} size={16} className="mt-0.5 shrink-0" />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
      {confirmState && (
        <ConfirmDialog
          {...confirmState}
          onClose={(v) => {
            confirmState.resolve(v);
            setConfirmState(null);
          }}
        />
      )}
      {reauthState && (
        <ReauthDialog
          onClose={(v) => {
            reauthState.resolve(v);
            setReauthState(null);
          }}
        />
      )}
    </FeedbackContext.Provider>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input, button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-noite/40 p-4 backdrop-blur-[2px] sm:items-center" onClick={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        {children}
      </div>
    </div>
  );
}

function ConfirmDialog({ title, body, confirmLabel = "Confirmar", danger, requireText, onClose }: ConfirmOpts & { onClose: (v: boolean) => void }) {
  const [typed, setTyped] = useState("");
  const blocked = !!requireText && typed.trim().toLowerCase() !== requireText.trim().toLowerCase();
  return (
    <Modal title={title} onClose={() => onClose(false)}>
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${danger ? "bg-red-50 text-red-600" : "bg-aurora-50 text-eletrico"}`}>
          <Icon name={danger ? "alert" : "shield"} size={18} />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {body && <div className="mt-1.5 text-sm leading-6 text-slate-600">{body}</div>}
        </div>
      </div>
      {requireText && (
        <label className="mt-4 block text-xs font-medium text-slate-500">
          Para confirmar, escreve <strong className="text-noite">{requireText}</strong>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm" autoComplete="off" />
        </label>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button onClick={() => onClose(false)} className="h-10 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">
          Cancelar
        </button>
        <button
          onClick={() => onClose(true)}
          disabled={blocked}
          className={`h-10 rounded-xl px-4 text-sm font-semibold text-white disabled:opacity-50 ${danger ? "bg-red-600 hover:bg-red-700" : "bg-noite hover:bg-noite-800"}`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

/** Reautenticação: confirma o código da app autenticadora (renova o 2FA da sessão). */
function ReauthDialog({ onClose }: { onClose: (v: boolean) => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      const { data, error: listError } = await supabase.auth.mfa.listFactors();
      const factor = data?.totp?.find((f) => f.status === "verified");
      if (listError || !factor) throw new Error("Não encontrámos a verificação em dois passos nesta conta.");
      const { error: vError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
      if (vError) throw new Error("Código inválido ou expirado. Tenta o código atual da app.");
      onClose(true);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Confirmar identidade" onClose={() => onClose(false)}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-aurora-50 text-eletrico">
          <Icon name="lock" size={18} />
        </span>
        <div>
          <h2 className="text-base font-semibold">Confirma a tua identidade</h2>
          <p className="mt-1.5 text-sm leading-6 text-slate-600">Esta operação é crítica. Escreve o código de 6 dígitos da tua app autenticadora.</p>
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{6}$/.test(code.trim())) void verify();
        }}
        className="mt-4"
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Código de 6 dígitos"
          placeholder="000000"
          className="h-12 w-full rounded-xl border border-slate-200 px-3 text-center font-mono text-xl tracking-[0.4em]"
        />
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => onClose(false)} className="h-10 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">
            Cancelar
          </button>
          <button disabled={busy || code.length !== 6} className="h-10 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800 disabled:opacity-50">
            {busy ? "A verificar…" : "Confirmar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
