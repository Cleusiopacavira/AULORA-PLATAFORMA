"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { saveSettings } from "@/app/admin/actions";
import type { AppSettings, DowntimeKind, ModuleKey, ModuleNotice } from "@/lib/settings";

/** ISO → valor de <input type="datetime-local"> (fuso do browser). */
function toLocal(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);
import { Icon, type IconName } from "@/components/ui/Icon";
import { FormError, Spinner, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";
import { useAdminFeedback } from "@/components/admin/feedback";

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

const MODULE_LABEL: Record<string, string> = { kamba: "Kamba", review: "Revisão", mochila: "Mochila", ai: "AULORA AI", lab: "AULORA Lab", research: "AULORA Research" };

export function SettingsForm({ initial, canEdit }: { initial: AppSettings; canEdit: boolean }) {
  const [maintenance, setMaintenance] = useState(initial.maintenance.enabled);
  const [message, setMessage] = useState(initial.maintenance.message);
  const [registrations, setRegistrations] = useState(initial.registrationsOpen);
  const [aiLimit, setAiLimit] = useState(String(initial.aiMessagesPerHour));
  const [modules, setModules] = useState(initial.modules);
  const [maintKind, setMaintKind] = useState<DowntimeKind>(initial.maintenance.kind);
  const [maintUntil, setMaintUntil] = useState(toLocal(initial.maintenance.until));
  const [notices, setNotices] = useState<Partial<Record<ModuleKey, ModuleNotice>>>(initial.moduleNotices);
  const notice = (k: ModuleKey): ModuleNotice => notices[k] ?? { kind: "maintenance", message: "", until: null };
  const setNotice = (k: ModuleKey, patch: Partial<ModuleNotice>) => setNotices((n) => ({ ...n, [k]: { ...notice(k), ...patch } }));
  const [saved, setSaved] = useState(false);
  const save = useAction();
  const { confirm, toast } = useAdminFeedback();

  const dirty =
    maintenance !== initial.maintenance.enabled ||
    message !== initial.maintenance.message ||
    registrations !== initial.registrationsOpen ||
    Number(aiLimit) !== initial.aiMessagesPerHour ||
    (Object.keys(modules) as (keyof typeof modules)[]).some((k) => modules[k] !== initial.modules[k]) ||
    maintKind !== initial.maintenance.kind ||
    fromLocal(maintUntil) !== (initial.maintenance.until ? new Date(initial.maintenance.until).toISOString() : null) ||
    JSON.stringify(notices) !== JSON.stringify(initial.moduleNotices);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    // Alterações que afetam todos os estudantes pedem confirmação explícita.
    const impact: string[] = [];
    if (maintenance && !initial.maintenance.enabled) impact.push("Ligar o modo de manutenção (os estudantes deixam de usar a plataforma)");
    if (!registrations && initial.registrationsOpen) impact.push("Fechar os registos (ninguém novo se consegue registar)");
    if (Number(aiLimit) === 0 && initial.aiMessagesPerHour !== 0) impact.push("Desligar a AULORA AI (limite 0)");
    for (const k of Object.keys(modules) as (keyof typeof modules)[]) if (!modules[k] && initial.modules[k]) impact.push(`Desligar o módulo ${MODULE_LABEL[k]}`);
    if (
      impact.length &&
      !(await confirm({
        title: "Confirmar alterações com impacto",
        body: (
          <ul className="list-disc space-y-1 pl-5">
            {impact.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        ),
        confirmLabel: "Aplicar",
        danger: true,
      }))
    )
      return;
    save.run(
      () =>
        saveSettings({
          maintenanceEnabled: maintenance,
          maintenanceMessage: message,
          maintenanceKind: maintKind,
          maintenanceUntil: fromLocal(maintUntil),
          registrationsOpen: registrations,
          aiMessagesPerHour: Number(aiLimit),
          modules,
          // Só se envia quando mudou (precisa do SQL 18).
          ...(JSON.stringify(notices) !== JSON.stringify(initial.moduleNotices) ? { moduleNotices: notices } : {}),
        }),
      () => {
        setSaved(true);
        toast("Definições guardadas. Ficou registado na auditoria.");
      }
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
          <div className="mb-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Motivo
              <select value={maintKind} onChange={(e) => setMaintKind(e.target.value as DowntimeKind)} disabled={!canEdit} className="mt-1.5 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal">
                <option value="maintenance">Manutenção (correções)</option>
                <option value="update">Atualização (novidades)</option>
              </select>
            </label>
            <label className="text-sm font-medium">
              Previsão de regresso (opcional)
              <input type="datetime-local" value={maintUntil} onChange={(e) => setMaintUntil(e.target.value)} disabled={!canEdit} className="mt-1.5 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal" />
            </label>
          </div>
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
          description="Um módulo desligado deixa de aceitar pedidos e mostra aos estudantes uma página de manutenção ou atualização, com a tua mensagem e a previsão de regresso. No menu fica com um selo. Os dados não se perdem."
          control={null}
        >
          <ul className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["kamba", "Kamba", "Foto do quadro → explicação"],
                ["review", "Revisão", "Cartões, estudo e quiz"],
                ["mochila", "Mochila", "Envio de ficheiros"],
                ["ai", "AULORA AI", "Chat e planos de estudo"],
                ["lab", "AULORA Lab", "Programação, lógica e algoritmos"],
                ["research", "AULORA Research", "Trabalhos de investigação"],
              ] as const
            ).map(([key, label, hint]) => (
              <li key={key} className={`rounded-xl px-3.5 py-3 ring-1 ring-inset ${modules[key] ? "ring-slate-200" : "bg-amber-50/40 ring-amber-200"} ${modules[key] ? "" : "sm:col-span-2"}`}>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={`module-${key}`} className="min-w-0">
                    <span className="block text-sm font-medium">{label}</span>
                    <span className="block text-xs text-slate-500">{modules[key] ? hint : notice(key).kind === "update" ? "Desligado · em atualização" : "Desligado · em manutenção"}</span>
                  </label>
                  <Toggle id={`module-${key}`} checked={modules[key]} onChange={(v) => setModules((m) => ({ ...m, [key]: v }))} disabled={!canEdit} />
                </div>
                {!modules[key] && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-[180px_1fr_200px]">
                    <select
                      aria-label={`Motivo — ${label}`}
                      value={notice(key).kind}
                      onChange={(e) => setNotice(key, { kind: e.target.value as DowntimeKind })}
                      disabled={!canEdit}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
                    >
                      <option value="maintenance">Manutenção</option>
                      <option value="update">Atualização</option>
                    </select>
                    <input
                      aria-label={`Mensagem — ${label}`}
                      value={notice(key).message}
                      onChange={(e) => setNotice(key, { message: e.target.value })}
                      maxLength={300}
                      disabled={!canEdit}
                      placeholder="Mensagem para os estudantes (opcional)"
                      className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    />
                    <input
                      type="datetime-local"
                      aria-label={`Previsão de regresso — ${label}`}
                      value={toLocal(notice(key).until)}
                      onChange={(e) => setNotice(key, { until: fromLocal(e.target.value) })}
                      disabled={!canEdit}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
                    />
                    <a href={`/estado/${key}`} target="_blank" rel="noopener" className="text-xs font-medium text-eletrico hover:underline sm:col-span-3">
                      Pré-visualizar a página (mostra o que já está guardado) →
                    </a>
                  </div>
                )}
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
