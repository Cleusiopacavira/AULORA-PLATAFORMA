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
  const [modules, setModules] = useState(initial.modules);
  const [saved, setSaved] = useState(false);
  const save = useAction();

  const dirty =
    maintenance !== initial.maintenance.enabled ||
    message !== initial.maintenance.message ||
    registrations !== initial.registrationsOpen ||
    Number(aiLimit) !== initial.aiMessagesPerHour ||
    (Object.keys(modules) as (keyof typeof modules)[]).some((k) => modules[k] !== initial.modules[k]);

  function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    save.run(
      () => saveSettings({ maintenanceEnabled: maintenance, maintenanceMessage: message, registrationsOpen: registrations, aiMessagesPerHour: Number(aiLimit), modules }),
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
          description="Os estudantes veem uma página de manutenção em vez do painel e a AI fica parada. Tu e os outros admins continuam a entrar normalmente (com uma faixa amarela de aviso), para poderem trabalhar."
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
          <a href="/manutencao" target="_blank" rel="noopener" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-eletrico hover:underline">
            Ver o ecrã que os estudantes veem <Icon name="arrowRight" size={14} />
          </a>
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

        <Row
          icon="dashboard"
          title="Módulos"
          description="Um módulo desligado desaparece do menu dos estudantes e deixa de aceitar pedidos (útil se um fornecedor de AI falhar ou o espaço acabar). Os dados não se perdem."
          control={null}
        >
          <ul className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["kamba", "Kamba", "Foto do quadro → explicação"],
                ["review", "Revisão", "Cartões, estudo e quiz"],
                ["mochila", "Mochila", "Envio de ficheiros"],
                ["ai", "AULORA AI", "Chat e planos de estudo"],
              ] as const
            ).map(([key, label, hint]) => (
              <li key={key} className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 ring-1 ring-inset ring-slate-200">
                <label htmlFor={`module-${key}`} className="min-w-0">
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-xs text-slate-500">{modules[key] ? hint : "Desligado"}</span>
                </label>
                <Toggle id={`module-${key}`} checked={modules[key]} onChange={(v) => setModules((m) => ({ ...m, [key]: v }))} disabled={!canEdit} />
              </li>
            ))}
          </ul>
        </Row>
      </div>

      {canEdit && (
        <div
          className={`flex flex-wrap items-center justify-end gap-3 ${
            dirty ? "sticky bottom-4 z-20 rounded-2xl bg-noite px-4 py-3 shadow-xl ring-1 ring-white/10" : ""
          }`}
        >
          {dirty && (
            <span className="mr-auto inline-flex items-center gap-2 text-sm font-medium text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" /> Tens alterações por guardar — só têm efeito depois de guardares.
            </span>
          )}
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
