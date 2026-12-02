"use client";

import { useState, useTransition } from "react";
import { revokeSessions, updateProfile } from "@/app/admin/actions";
import { useAdminFeedback } from "@/components/admin/feedback";
import { Icon } from "@/components/ui/Icon";

type Session = { id: string; created_at: string; updated_at: string | null; aal: string | null; user_agent: string | null; is_current: boolean };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-PT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

/** Device legível a partir do user agent (sem guardar nada). */
function device(ua: string | null) {
  if (!ua) return "Dispositivo desconhecido";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return [br, os].filter(Boolean).join(" · ");
}

/** Gestão reservada ao super admin: editar perfil e terminar sessões. */
export function SuperPanel({
  userId,
  fullName,
  institution,
  sessions,
  isSelf,
}: {
  userId: string;
  fullName: string;
  institution: string;
  sessions: Session[] | null;
  isSelf: boolean;
}) {
  const { toast, confirm, critical } = useAdminFeedback();
  const [name, setName] = useState(fullName);
  const [inst, setInst] = useState(institution);
  const [pending, start] = useTransition();
  const dirty = name !== fullName || inst !== institution;
  const input = "mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm";

  function saveProfile() {
    start(async () => {
      const r = await updateProfile(userId, name, inst);
      toast(r.ok ? "Perfil atualizado (registado na auditoria)." : r.error, r.ok ? "ok" : "error");
    });
  }

  async function revoke() {
    const ok = await confirm({
      title: "Terminar todas as sessões",
      body: "A conta é desligada em todos os dispositivos (o acesso já emitido expira em até 1 hora). A pessoa pode voltar a entrar com a palavra-passe.",
      confirmLabel: "Terminar sessões",
      danger: true,
    });
    if (!ok) return;
    start(async () => {
      const r = await critical(() => revokeSessions(userId));
      toast(r.ok ? "Sessões terminadas." : r.error, r.ok ? "ok" : "error");
    });
  }

  return (
    <section className="rounded-2xl bg-white ring-1 ring-slate-200/80">
      <div className="flex items-center gap-2 px-5 pb-2 pt-5">
        <Icon name="shield" size={16} className="text-eletrico" />
        <h2 className="text-base font-semibold">Gestão de super admin</h2>
      </div>
      <div className="space-y-3 px-5 pb-5">
        <label className="block text-xs font-medium text-slate-500">
          Nome
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={input} />
        </label>
        <label className="block text-xs font-medium text-slate-500">
          Instituição
          <input value={inst} onChange={(e) => setInst(e.target.value)} maxLength={150} className={input} />
        </label>
        <button onClick={saveProfile} disabled={!dirty || pending} className="h-9 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800 disabled:opacity-50">
          Guardar perfil
        </button>
      </div>
      <div className="border-t border-slate-100 px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Sessões ativas</h3>
          {sessions && sessions.length > 0 && !isSelf && (
            <button onClick={revoke} disabled={pending} className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50">
              Terminar todas
            </button>
          )}
        </div>
        {sessions === null ? (
          <p className="mt-2 text-xs text-slate-500">Disponível depois do SQL 18.</p>
        ) : sessions.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Sem sessões abertas.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {sessions.map((s) => (
              <li key={s.id} className="rounded-xl bg-nevoa px-3 py-2 text-xs">
                <p className="font-medium text-noite">
                  {device(s.user_agent)}
                  {s.is_current && <span className="ml-1.5 rounded bg-eletrico px-1 py-0.5 text-[10px] text-white">esta</span>}
                  {s.aal === "aal2" && <span className="ml-1.5 rounded bg-emerald-100 px-1 py-0.5 text-[10px] text-emerald-800">2FA</span>}
                </p>
                <p className="text-slate-500">
                  Início {fmt(s.created_at)} · última utilização {fmt(s.updated_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
