"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { saveSettings } from "@/app/admin/actions";
import type { AppSettings } from "@/lib/settings";
import { Icon, type IconName } from "@/components/ui/Icon";
import { FormError, Spinner, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";

function Toggle({ id, checked, onChange, disabled }: { id: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-60 ${checked ? "bg-eletrico" : "bg-slate-300"}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-6" : "left-1"}`} />
    </button>
  );
}

function Row({ icon, title, description, control, children }: { icon: IconName; title: string; description: string; control: ReactNode; children?: ReactNode }) {
  return (
    <div className="px-5 py-5">
      <div className="flex items-start gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-aurora-50 text-eletrico">
          <Icon name={icon} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 text-sm leading-6 text-slate-500">{description}</p>
        </div>
        <div className="shrink-0">{control}</div>
      </div>
      {children && <div className="mt-4 pl-14">{children}</div>}
    </div>
  );
}

export function SettingsForm({ initial, canEdit }: { initial: AppSettings; canEdit: boolean }) {
  const [maintenance, setMaintenance] = useState(initial.maintenance.enabled);
  const [message, setMessage] = useState(initial.maintenance.message);
  const [registrations, setRegistrations] = useState(initial.registrationsOpen);
  const [aiLimit, setAiLimit] = useState(String(initial.aiMessagesPerHour));
  const [saved, setSaved] = useState(false);
  const save = useAction();

  const dirty =
    maintenance !== initial.maintenance.enabled ||
    message !== initial.maintenance.message ||
    registrations !== initial.registrationsOpen ||
    Number(aiLimit) !== initial.aiMessagesPerHour;

  function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    save.run(
      () => saveSettings({ maintenanceEnabled: maintenance, maintenanceMessage: message, registrationsOpen: registrations, aiMessagesPerHour: Number(aiLimit) }),
      () => setSaved(true)
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!canEdit && (
        <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="shield" size={16} /> Só um super admin pode alterar as definições.
        </p>
      )}

      <div className="divide-y divide-slate-100 rounded-2xl bg-white ring-1 ring-slate-200/80">
        <Row
          icon="alert"
          title="Modo de manutenção"
          description="Os estudantes veem uma página de manutenção em vez do painel. Os admins continuam a entrar normalmente."
          control={<Toggle id="maintenance" checked={maintenance} onChange={setMaintenance} disabled={!canEdit} />}
        >
          <label htmlFor="maintenance-message" className="mb-1.5 block text-sm font-medium">
            Mensagem para os estudantes
          </label>
          <Textarea
            id="maintenance-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={500}
            disabled={!canEdit}
            placeholder="Ex.: Estamos a melhorar a AULORA. Voltamos hoje às 23h."
          />
        </Row>

        <Row
          icon="user"
          title="Novos registos"
          description="Com os registos fechados, a página de criar conta mostra um aviso em vez do formulário."
          control={<Toggle id="registrations" checked={registrations} onChange={setRegistrations} disabled={!canEdit} />}
        >
          {!registrations && (
            <p className="text-xs leading-5 text-slate-500">
              Para bloquear também quem tente registar-se pela API, desliga em Supabase → Authentication → Sign In / Providers →
              &quot;Allow new users to sign up&quot;.
            </p>
          )}
        </Row>

        <Row
          icon="sparkles"
          title="Limite da AULORA AI"
          description="Mensagens por estudante por hora. Controla os custos e o abuso. 0 desliga a AI para todos."
          control={
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={500}
                inputMode="numeric"
                value={aiLimit}
                onChange={(e) => setAiLimit(e.target.value)}
                disabled={!canEdit}
                aria-label="Mensagens por hora"
                className="h-10 w-20 rounded-xl border border-slate-200 bg-white px-3 text-right text-sm tabular-nums outline-none focus:border-eletrico focus:ring-4 focus:ring-eletrico/15 disabled:bg-slate-50"
              />
              <span className="text-sm text-slate-500">/ hora</span>
            </div>
          }
        />
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          <FormError>{save.error}</FormError>
          {saved && !dirty && (
            <span role="status" className="inline-flex items-center gap-1.5 text-sm text-emerald-700">
              <Icon name="check" size={16} /> Definições guardadas
            </span>
          )}
          <button type="submit" disabled={save.pending || !dirty} className={buttonStyles.primary}>
            {save.pending && <Spinner />} Guardar alterações
          </button>
        </div>
      )}
    </form>
  );
}
