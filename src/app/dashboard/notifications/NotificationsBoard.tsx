"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { FormError, PageHeader, Select, Spinner, buttonStyles, useAction } from "@/components/dashboard/ui";
import { currentSubscription, pushSupport, subscribePush, unsubscribePush, type PushSupport } from "@/lib/push/client";
import { markNotificationsRead, removePushSubscription, saveNotificationPrefs, savePushSubscription, sendTestNotification } from "./actions";
import { KIND_META, PREF_OPTIONS, type AppNotification, type NotificationPrefs } from "./types";

const whenFmt = new Intl.DateTimeFormat("pt-PT", { timeZone: "Africa/Luanda", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
export const formatWhen = (iso: string) => whenFmt.format(new Date(iso)).replace(",", " ·");

type DeviceState = "checking" | "on" | "off" | PushSupport;

export function NotificationsBoard({
  initialPrefs,
  items,
  devices,
  available,
  preview,
  vapidPublicKey,
}: {
  initialPrefs: NotificationPrefs;
  items: AppNotification[];
  devices: number;
  available: boolean;
  preview: boolean;
  vapidPublicKey: string;
}) {
  const router = useRouter();
  const [prefs, setPrefs] = useState(initialPrefs);
  const [saved, setSaved] = useState(false);
  const [device, setDevice] = useState<DeviceState>("checking");
  const [deviceError, setDeviceError] = useState("");
  const [busy, setBusy] = useState(false);
  const [testMsg, setTestMsg] = useState("");
  const save = useAction();
  const test = useAction();
  const readAll = useAction();
  const unread = items.filter((n) => !n.read_at).length;

  // Estado deste browser (só existe no cliente).
  useEffect(() => {
    let active = true;
    const support = pushSupport();
    const check: Promise<DeviceState> =
      support !== "supported"
        ? Promise.resolve(support)
        : currentSubscription().then((sub) => (sub && Notification.permission === "granted" ? "on" : "off"));
    check.catch((): DeviceState => "off").then((state) => active && setDevice(state));
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof NotificationPrefs>(key: K, value: NotificationPrefs[K]) {
    setSaved(false);
    setPrefs((p) => ({ ...p, [key]: value }));
  }

  async function enable() {
    setDeviceError("");
    if (!vapidPublicKey) {
      setDeviceError("As notificações push ainda não estão configuradas no servidor.");
      return;
    }
    setBusy(true);
    try {
      const sub = await subscribePush(vapidPublicKey);
      const r = await savePushSubscription(sub);
      if (!r.ok) throw new Error(r.error);
      setDevice("on");
      router.refresh();
    } catch (e) {
      setDeviceError(e instanceof Error ? e.message : "Não foi possível ativar.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setDeviceError("");
    setBusy(true);
    try {
      const endpoint = await unsubscribePush();
      if (endpoint) await removePushSubscription(endpoint);
      setDevice("off");
      router.refresh();
    } catch {
      setDeviceError("Não foi possível desativar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Notificações"
        description="Lembretes de aulas, testes e prazos, mesmo com a AULORA fechada."
        action={
          unread > 0 ? (
            <button type="button" className={buttonStyles.secondary} disabled={readAll.pending} onClick={() => readAll.run(() => markNotificationsRead(), () => router.refresh())}>
              {readAll.pending ? <Spinner /> : <Icon name="check" size={16} />} Marcar todas como lidas
            </button>
          ) : null
        }
      />

      {!available && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          As notificações ainda estão a ser preparadas. Volta a esta página mais tarde.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-2">
          {/* Este dispositivo */}
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
            <div className="flex items-start gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${device === "on" ? "bg-emerald-50 text-emerald-600" : "bg-aurora-50 text-eletrico"}`}>
                <Icon name="bell" size={20} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Este dispositivo</h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  {device === "on"
                    ? "Notificações ativas. Vais recebê-las mesmo com a AULORA fechada."
                    : device === "checking"
                      ? "A verificar…"
                      : device === "ios-needs-install"
                        ? "No iPhone/iPad: toca em Partilhar → “Adicionar ao ecrã principal”, abre a AULORA a partir daí e ativa aqui."
                        : device === "unsupported"
                          ? "Este browser não suporta notificações push. Experimenta o Chrome, Edge ou Firefox."
                          : "Ativa para receberes os lembretes neste computador ou telemóvel."}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <FormError>{deviceError}</FormError>
              {device === "off" && (
                <button type="button" onClick={enable} disabled={busy || preview || !available} className={`${buttonStyles.primary} w-full`}>
                  {busy ? <Spinner /> : <Icon name="bell" size={16} />} Ativar notificações
                </button>
              )}
              {device === "on" && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={test.pending}
                    onClick={() => {
                      setTestMsg("");
                      test.run(() => sendTestNotification(), () => {
                        setTestMsg("Enviada! Deve aparecer dentro de segundos.");
                        router.refresh();
                      });
                    }}
                    className={`${buttonStyles.primary} flex-1`}
                  >
                    {test.pending ? <Spinner /> : <Icon name="send" size={16} />} Enviar teste
                  </button>
                  <button type="button" onClick={disable} disabled={busy} className={buttonStyles.secondary}>
                    Desativar
                  </button>
                </div>
              )}
              <FormError>{test.error}</FormError>
              {testMsg && <p role="status" className="text-sm text-emerald-700">{testMsg}</p>}
              {devices > 0 && (
                <p className="text-xs text-slate-400">
                  {devices === 1 ? "1 dispositivo ativo na tua conta." : `${devices} dispositivos ativos na tua conta.`}
                </p>
              )}
              {preview && <p className="text-xs text-amber-700">Modo de pré-visualização: não é possível ativar.</p>}
            </div>
          </section>

          {/* Preferências */}
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
            <h2 className="text-base font-semibold">O que queres lembrar</h2>
            <p className="mt-1 text-sm text-slate-500">Escolhe com quanta antecedência te avisamos.</p>

            <form
              className="mt-5 space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                save.run(() => saveNotificationPrefs(prefs), () => setSaved(true));
              }}
            >
              <PrefRow
                id="pref-events"
                icon="calendar"
                title="Aulas e eventos do Planner"
                enabled={prefs.events_enabled}
                onToggle={(v) => update("events_enabled", v)}
                value={prefs.event_minutes}
                options={PREF_OPTIONS.eventMinutes}
                onChange={(v) => update("event_minutes", v)}
              />
              <PrefRow
                id="pref-assessments"
                icon="book"
                title="Testes e exames"
                hint="Às 08:00 nos dias antes e às 07:00 no próprio dia."
                enabled={prefs.assessments_enabled}
                onToggle={(v) => update("assessments_enabled", v)}
                value={prefs.assessment_days}
                options={PREF_OPTIONS.assessmentDays}
                onChange={(v) => update("assessment_days", v)}
              />
              <PrefRow
                id="pref-tasks"
                icon="tasks"
                title="Prazos de tarefas"
                hint="Tarefas sem hora marcada: às 08:00."
                enabled={prefs.tasks_enabled}
                onToggle={(v) => update("tasks_enabled", v)}
                value={prefs.task_hours}
                options={PREF_OPTIONS.taskHours}
                onChange={(v) => update("task_hours", v)}
              />
              <PrefRow
                id="pref-reviews"
                icon="cards"
                title="Cartões para rever"
                hint="Às 18:00, se tiveres cartões da Revisão à espera."
                enabled={prefs.reviews_enabled}
                onToggle={(v) => update("reviews_enabled", v)}
              />

              <FormError>{save.error}</FormError>
              <div className="flex items-center gap-3">
                <button type="submit" disabled={save.pending || preview || !available} className={buttonStyles.primary}>
                  {save.pending && <Spinner />} Guardar preferências
                </button>
                {saved && (
                  <span role="status" className="animate-fade-in flex items-center gap-1.5 text-sm text-emerald-700">
                    <Icon name="check" size={15} /> Guardado
                  </span>
                )}
              </div>
            </form>
          </section>
        </div>

        {/* Histórico */}
        <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6 lg:col-span-3">
          <h2 className="text-base font-semibold">Recentes</h2>
          {items.length === 0 ? (
            <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-aurora-50 text-eletrico">
                <Icon name="bell" size={20} />
              </span>
              <p className="mt-3 text-sm font-medium">Ainda sem lembretes</p>
              <p className="mt-1 max-w-xs text-sm text-slate-500">
                Adiciona aulas no <Link href="/dashboard/planner" className="text-eletrico hover:underline">Planner</Link>, testes em{" "}
                <Link href="/dashboard/subjects" className="text-eletrico hover:underline">Disciplinas</Link> e prazos nas{" "}
                <Link href="/dashboard/tasks" className="text-eletrico hover:underline">Tarefas</Link>.
              </p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {items.map((n) => (
                <NotificationRow key={n.id} n={n} onOpen={() => (n.read_at ? undefined : void markNotificationsRead([n.id]))} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function PrefRow({
  id,
  icon,
  title,
  hint,
  enabled,
  onToggle,
  value,
  options,
  onChange,
}: {
  id: string;
  icon: "calendar" | "book" | "tasks" | "cards";
  title: string;
  hint?: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  value?: number;
  options?: readonly { value: number; label: string }[];
  onChange?: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`${id}-on`} className="flex items-center gap-2.5 text-sm font-medium">
          <Icon name={icon} size={17} className="text-slate-400" /> {title}
        </label>
        <button
          id={`${id}-on`}
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => onToggle(!enabled)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition ${enabled ? "bg-eletrico" : "bg-slate-300"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${enabled ? "left-[22px]" : "left-0.5"}`} />
        </button>
      </div>
      {enabled && (
        <div className="mt-2.5 pl-7">
          {options && onChange && (
            <Select id={id} aria-label={`Antecedência: ${title}`} value={value} onChange={(e) => onChange(Number(e.target.value))}>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
          {hint && <p className={`${options ? "mt-1.5" : ""} text-xs text-slate-500`}>{hint}</p>}
        </div>
      )}
    </div>
  );
}

export function NotificationRow({ n, compact = false, onOpen }: { n: AppNotification; compact?: boolean; onOpen?: () => void }) {
  const meta = KIND_META[n.kind] ?? KIND_META.test;
  return (
    <li>
      <Link
        href={n.url}
        onClick={onOpen}
        className={`flex gap-3 rounded-xl ${compact ? "px-2 py-2.5" : "px-2 py-3.5"} transition hover:bg-nevoa`}
      >
        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${n.read_at ? "bg-nevoa text-slate-400" : "bg-aurora-50 text-eletrico"}`}>
          <Icon name={meta.icon} size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-2">
            <span className={`flex-1 text-sm ${n.read_at ? "text-slate-600" : "font-semibold text-noite"}`}>{n.title}</span>
            {!n.read_at && <span aria-label="Não lida" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-eletrico" />}
          </span>
          {n.body && <span className="mt-0.5 block text-sm text-slate-500">{n.body}</span>}
          <span className="mt-1 block text-xs text-slate-400">
            {meta.label} · {formatWhen(n.fire_at)}
          </span>
        </span>
      </Link>
    </li>
  );
}
