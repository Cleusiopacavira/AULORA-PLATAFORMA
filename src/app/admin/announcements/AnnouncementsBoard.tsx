"use client";

import { useState, type FormEvent } from "react";
import { deleteAnnouncement, saveAnnouncement, type AnnouncementInput } from "@/app/admin/actions";
import { ANNOUNCEMENT_LEVEL, type Announcement } from "@/lib/admin/types";
import { Icon } from "@/components/ui/Icon";
import { DeleteButton, Field, FormError, Input, Modal, PageHeader, Select, Spinner, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";
import { Badge, formatDateTime } from "@/components/admin/ui";

const LEVEL_STYLE = {
  info: { box: "bg-aurora-50 text-noite ring-aurora-100", icon: "bell" as const, iconColor: "text-eletrico" },
  warning: { box: "bg-amber-50 text-amber-900 ring-amber-100", icon: "alert" as const, iconColor: "text-amber-600" },
  success: { box: "bg-emerald-50 text-emerald-900 ring-emerald-100", icon: "sparkles" as const, iconColor: "text-emerald-600" },
};

/** Estado de publicação, tendo em conta ativo + janela de datas. */
function status(a: Announcement, now: number): { label: string; tone: "green" | "neutral" | "amber" | "blue" } {
  if (!a.active) return { label: "Rascunho", tone: "neutral" };
  if (a.starts_at && new Date(a.starts_at).getTime() > now) return { label: "Agendado", tone: "blue" };
  if (a.ends_at && new Date(a.ends_at).getTime() <= now) return { label: "Terminado", tone: "amber" };
  return { label: "Publicado", tone: "green" };
}

/** ISO → valor para <input type="datetime-local"> no fuso do browser. */
function toLocal(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AnnouncementsBoard({ announcements, nowIso }: { announcements: Announcement[]; nowIso: string }) {
  const [editing, setEditing] = useState<Announcement | "new" | null>(null);
  const now = new Date(nowIso).getTime();

  return (
    <>
      <PageHeader
        title="Anúncios"
        description="Mensagens que aparecem no topo do painel de todos os estudantes."
        action={
          <button type="button" onClick={() => setEditing("new")} className={buttonStyles.primary}>
            <Icon name="plus" size={16} /> Novo anúncio
          </button>
        }
      />

      {announcements.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-aurora-50 text-eletrico">
            <Icon name="bell" size={22} />
          </span>
          <h2 className="mt-4 text-base font-semibold">Ainda não há anúncios</h2>
          <p className="mt-1.5 max-w-sm text-sm leading-6 text-slate-500">Avisa os estudantes de manutenções, novidades ou prazos importantes.</p>
          <button type="button" onClick={() => setEditing("new")} className={`${buttonStyles.primary} mt-6`}>
            <Icon name="plus" size={16} /> Criar anúncio
          </button>
        </div>
      ) : (
        <ul className="stagger space-y-3">
          {announcements.map((a) => {
            const st = status(a, now);
            const style = LEVEL_STYLE[a.level];
            return (
              <li key={a.id} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  {/* Pré-visualização tal como o estudante vê */}
                  <div className={`flex min-w-0 flex-1 items-start gap-3 rounded-xl px-4 py-3 ring-1 ${style.box}`}>
                    <Icon name={style.icon} size={18} className={`mt-0.5 shrink-0 ${style.iconColor}`} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{a.title}</p>
                      {a.body && <p className="mt-0.5 text-sm opacity-80">{a.body}</p>}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:w-56 sm:flex-col sm:items-end">
                    <div className="flex flex-wrap gap-1.5 sm:justify-end">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      <Badge>{ANNOUNCEMENT_LEVEL[a.level]}</Badge>
                      <Badge tone="blue">{a.audience_institution ? `Só ${a.audience_institution}` : "Todos"}</Badge>
                    </div>
                    <p className="text-right text-[11px] leading-4 text-slate-400">
                      {a.ends_at ? `Até ${formatDateTime(a.ends_at)}` : "Sem data de fim"}
                    </p>
                    <button type="button" onClick={() => setEditing(a)} className={buttonStyles.secondary}>
                      <Icon name="pencil" size={14} /> Editar
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && <AnnouncementEditor key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function AnnouncementEditor({ initial, onClose }: { initial: Announcement | null; onClose: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [level, setLevel] = useState<Announcement["level"]>(initial?.level ?? "info");
  const [active, setActive] = useState(initial?.active ?? true);
  const [startsAt, setStartsAt] = useState(toLocal(initial?.starts_at ?? null));
  const [endsAt, setEndsAt] = useState(toLocal(initial?.ends_at ?? null));
  const [audience, setAudience] = useState(initial?.audience_institution ?? "");
  const style = LEVEL_STYLE[level];
  const save = useAction();
  const remove = useAction();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      save.setError("Indica um título.");
      return;
    }
    const input: AnnouncementInput = {
      id: initial?.id,
      title,
      body,
      level,
      active,
      // datetime-local está no fuso do browser: converte para ISO aqui.
      starts_at: startsAt ? new Date(startsAt).toISOString() : null,
      ends_at: endsAt ? new Date(endsAt).toISOString() : null,
      audience: audience.trim() || null,
    };
    save.run(() => saveAnnouncement(input), onClose);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={initial ? "Editar anúncio" : "Novo anúncio"}
      footer={
        <>
          {initial && <DeleteButton pending={remove.pending} onConfirm={() => remove.run(() => deleteAnnouncement(initial.id), onClose)} />}
          <button type="button" onClick={onClose} className={buttonStyles.secondary}>Cancelar</button>
          <button type="submit" form="announcement-form" disabled={save.pending} className={buttonStyles.primary}>
            {save.pending && <Spinner />} {initial ? "Guardar" : "Publicar"}
          </button>
        </>
      }
    >
      <form id="announcement-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError>{save.error || remove.error}</FormError>
        <Field label="Título" htmlFor="an-title">
          <Input id="an-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Ex.: Manutenção no sábado" autoFocus />
        </Field>
        <Field label="Mensagem (opcional)" htmlFor="an-body">
          <Textarea id="an-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tipo" htmlFor="an-level">
            <Select id="an-level" value={level} onChange={(e) => setLevel(e.target.value as Announcement["level"])}>
              {Object.entries(ANNOUNCEMENT_LEVEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </Select>
          </Field>
          <Field label="Estado" htmlFor="an-active">
            <Select id="an-active" value={active ? "1" : "0"} onChange={(e) => setActive(e.target.value === "1")}>
              <option value="1">Publicado</option>
              <option value="0">Rascunho (não aparece)</option>
            </Select>
          </Field>
          <Field label="Começa (opcional)" htmlFor="an-start">
            <Input id="an-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </Field>
          <Field label="Termina (opcional)" htmlFor="an-end">
            <Input id="an-end" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </Field>
        </div>
        <Field label="Público-alvo" htmlFor="an-audience">
          <Input id="an-audience" value={audience} onChange={(e) => setAudience(e.target.value)} maxLength={150} placeholder="Vazio = todos os estudantes · ou o nome exato da instituição" />
        </Field>
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">Pré-visualização (como o estudante vê)</p>
          <div className={`flex items-start gap-3 rounded-xl px-4 py-3 ring-1 ${style.box}`}>
            <Icon name={style.icon} size={18} className={`mt-0.5 shrink-0 ${style.iconColor}`} />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{title || "Título do anúncio"}</p>
              {body && <p className="mt-0.5 text-sm opacity-80">{body}</p>}
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}
