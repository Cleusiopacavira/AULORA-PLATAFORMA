"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteUser, sendAccountEmail, setRole, setSuspension, type ActionResult } from "@/app/admin/actions";
import { ROLE_LABEL, ROLE_TEXT, type AdminRole } from "@/lib/admin/types";
import { useAdminFeedback } from "@/components/admin/feedback";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { FormError, Modal, Spinner, Textarea, Input, buttonStyles } from "@/components/dashboard/ui";

type Target = { id: string; email: string; role: AdminRole | null; suspended: boolean; confirmed: boolean };
type Dialog = null | "suspend" | "delete";

export function UserActions({ user, viewerRole, isSelf }: { user: Target; viewerRole: AdminRole; isSelf: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [reason, setReason] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const { critical, toast } = useAdminFeedback();

  const isSuper = viewerRole === "super_admin";
  // Só um super admin mexe noutro admin.
  const canModerate = !isSelf && (isSuper || !user.role);

  /** Corre a ação; as críticas (papel, apagar) pedem o código 2FA se o servidor o exigir. */
  function run(key: string, action: () => Promise<ActionResult>, success: string, after?: () => void) {
    setError("");
    setNotice("");
    setBusy(key);
    start(async () => {
      try {
        const r = await critical(action);
        if (r.ok) {
          setNotice(success);
          toast(success);
          setDialog(null);
          after?.();
          router.refresh();
        } else setError(r.error);
      } catch {
        setError("Sem ligação ao servidor. Tenta novamente.");
      } finally {
        setBusy(null);
      }
    });
  }

  const row = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-nevoa disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <aside className="space-y-5">
      <section className="rounded-2xl bg-white p-2 ring-1 ring-slate-200/80">
        <h2 className="px-3 pb-1 pt-3 text-base font-semibold">Ações</h2>
        {isSelf && <p className="px-3 pb-2 text-xs text-slate-500">Esta é a tua conta: não a podes suspender, apagar nem mudar o teu papel aqui.</p>}

        <div className="space-y-0.5 py-1">
          {!user.confirmed && (
            <button type="button" disabled={pending} onClick={() => run("confirm", () => sendAccountEmail(user.id, "confirmation"), "Enviámos um novo código de confirmação.")} className={row}>
              {busy === "confirm" ? <Spinner /> : <Icon name="send" size={16} className="text-slate-400" />}
              Reenviar código de confirmação
            </button>
          )}
          <button type="button" disabled={pending} onClick={() => run("reset", () => sendAccountEmail(user.id, "password_reset"), "Enviámos o email para repor a palavra-passe.")} className={row}>
            {busy === "reset" ? <Spinner /> : <Icon name="shield" size={16} className="text-slate-400" />}
            Enviar reposição de palavra-passe
          </button>

          {canModerate &&
            (user.suspended ? (
              <button type="button" disabled={pending} onClick={() => run("unsuspend", () => setSuspension(user.id, false), "Conta reativada.")} className={row}>
                {busy === "unsuspend" ? <Spinner /> : <Icon name="check" size={16} className="text-emerald-600" />}
                Reativar conta
              </button>
            ) : (
              <button type="button" disabled={pending} onClick={() => { setReason(""); setDialog("suspend"); }} className={`${row} text-amber-700`}>
                <Icon name="alert" size={16} /> Suspender conta
              </button>
            ))}
        </div>

        {isSuper && !isSelf && (
          <div className="border-t border-slate-100 px-3 py-3">
            <label htmlFor="role" className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Papel
            </label>
            <select
              id="role"
              value={user.role ?? "none"}
              disabled={pending}
              onChange={(e) => {
                const value = e.target.value as AdminRole | "none";
                run("role", () => setRole(user.id, value), value === "none" ? "Papel de admin retirado." : `Agora é ${ROLE_LABEL[value]}.`);
              }}
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-eletrico focus:ring-4 focus:ring-eletrico/15"
            >
              <option value="none">Estudante</option>
              <option value="support">Suporte</option>
              <option value="admin">Admin</option>
              <option value="super_admin">Super admin</option>
            </select>
            <p className="mt-1.5 text-[11px] leading-4 text-slate-400">{user.role ? ROLE_TEXT[user.role] : "Sem acesso ao painel de administração."}</p>
            {user.role === "admin" && (
              <Link href="/admin/security" className="mt-1 inline-block text-[11px] font-semibold text-eletrico hover:underline">
                Definir as áreas deste admin em Segurança
              </Link>
            )}
            <p className="mt-1 text-[11px] leading-4 text-slate-400">Mudar papéis pede o código 2FA (reautenticação).</p>
          </div>
        )}

        {isSuper && !isSelf && (
          <div className="border-t border-slate-100 p-1 pt-2">
            <button type="button" disabled={pending} onClick={() => { setConfirmEmail(""); setDialog("delete"); }} className={`${row} text-red-600 hover:bg-red-50`}>
              <Icon name="trash" size={16} /> Apagar conta
            </button>
          </div>
        )}

        <div className="space-y-2 px-2 pb-2">
          <FormError>{error}</FormError>
          {notice && (
            <p role="status" className="animate-fade-in flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              <Icon name="check" size={16} /> {notice}
            </p>
          )}
        </div>
      </section>

      {/* Suspender */}
      <Modal
        open={dialog === "suspend"}
        onClose={() => setDialog(null)}
        title="Suspender conta"
        description={`${user.email} deixa de conseguir entrar e as sessões abertas são bloqueadas. Podes reativar a qualquer momento.`}
        footer={
          <>
            <button type="button" onClick={() => setDialog(null)} className={buttonStyles.secondary}>Cancelar</button>
            <button type="button" disabled={pending} onClick={() => run("suspend", () => setSuspension(user.id, true, reason), "Conta suspensa.")} className={buttonStyles.danger}>
              {busy === "suspend" && <Spinner />} Suspender
            </button>
          </>
        }
      >
        <label htmlFor="reason" className="mb-1.5 block text-sm font-medium">Motivo (o estudante vê esta mensagem)</label>
        <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Ex.: Partilha de conteúdo impróprio." />
      </Modal>

      {/* Apagar */}
      <Modal
        open={dialog === "delete"}
        onClose={() => setDialog(null)}
        title="Apagar conta definitivamente"
        description="Apaga a conta e todos os dados do estudante: disciplinas, tarefas, eventos, notas e conversas. Não pode ser desfeito."
        footer={
          <>
            <button type="button" onClick={() => setDialog(null)} className={buttonStyles.secondary}>Cancelar</button>
            <button
              type="button"
              disabled={pending || confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()}
              onClick={() => run("delete", () => deleteUser(user.id, confirmEmail), "Conta apagada.", () => router.push("/admin/users"))}
              className={buttonStyles.danger}
            >
              {busy === "delete" && <Spinner />} Apagar para sempre
            </button>
          </>
        }
      >
        <label htmlFor="confirm-email" className="mb-1.5 block text-sm font-medium">
          Para confirmar, escreve <span className="font-semibold">{user.email}</span>
        </label>
        <Input id="confirm-email" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} autoComplete="off" />
      </Modal>
    </aside>
  );
}
