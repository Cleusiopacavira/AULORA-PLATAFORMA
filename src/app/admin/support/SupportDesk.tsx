"use client";

import { useEffect, useState, useTransition } from "react";
import { loadTicketEvents, ticketAction } from "@/app/admin/actions";
import { useAdminFeedback } from "@/components/admin/feedback";
import { Badge, formatDateTime, relativeTime } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";
import { TICKET_CATEGORY, TICKET_PRIORITY, TICKET_STATUS, type AdminTicket2, type TicketEvent, type TicketPriority, type TicketStatus } from "@/lib/admin/types";

const STATUS_TONE: Record<TicketStatus, "blue" | "amber" | "green"> = { open: "blue", in_progress: "amber", resolved: "green" };
const PRIORITY_TONE: Record<TicketPriority, "red" | "amber" | "neutral"> = { urgent: "red", high: "amber", normal: "neutral", low: "neutral" };

export function SupportDesk({
  tickets,
  agents,
  me,
  nowIso,
  preview,
}: {
  tickets: AdminTicket2[];
  agents: { user_id: string; email: string }[];
  me: string;
  nowIso: string;
  preview: boolean;
}) {
  const now = new Date(nowIso);
  const [selected, setSelected] = useState<string | null>(tickets[0]?.id ?? null);
  const current = tickets.find((t) => t.id === selected) ?? null;

  if (tickets.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-aurora-50 text-eletrico">
          <Icon name="lifebuoy" size={22} />
        </span>
        <h2 className="mt-4 text-base font-semibold">Sem pedidos aqui</h2>
        <p className="mt-1.5 text-sm text-slate-500">Muda os filtros ou espera por novos pedidos.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,380px)_1fr]">
      <ul className="space-y-2" aria-label="Pedidos">
        {tickets.map((t) => {
          const active = t.id === selected;
          return (
            <li key={t.id}>
              <button
                onClick={() => setSelected(t.id)}
                aria-current={active ? "true" : undefined}
                className={`w-full rounded-2xl bg-white px-4 py-3.5 text-left ring-1 transition ${active ? "ring-2 ring-eletrico/50" : "ring-slate-200/80 hover:ring-slate-300"}`}
              >
                <span className="flex items-start gap-2">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${t.status === "open" ? "bg-eletrico" : t.status === "in_progress" ? "bg-amber-500" : "bg-slate-300"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{t.subject}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {t.user_name || t.user_email} · {relativeTime(t.created_at, now)}
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      <Badge tone={STATUS_TONE[t.status]}>{TICKET_STATUS[t.status]}</Badge>
                      {t.priority !== "normal" && <Badge tone={PRIORITY_TONE[t.priority]}>{TICKET_PRIORITY[t.priority]}</Badge>}
                      <Badge>{t.assignee_email ? (t.assigned_to === me ? "Atribuído a ti" : t.assignee_email.split("@")[0]) : "Sem responsável"}</Badge>
                    </span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {current && <TicketPanel key={current.id} ticket={current} agents={agents} me={me} preview={preview} />}
    </div>
  );
}

function TicketPanel({ ticket: t, agents, me, preview }: { ticket: AdminTicket2; agents: { user_id: string; email: string }[]; me: string; preview: boolean }) {
  const { toast } = useAdminFeedback();
  const [status, setStatus] = useState<TicketStatus>(t.status);
  const [priority, setPriority] = useState<TicketPriority>(t.priority);
  const [assignee, setAssignee] = useState(t.assigned_to ?? "");
  const [reply, setReply] = useState("");
  const [events, setEvents] = useState<TicketEvent[] | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (preview) return;
    let alive = true;
    void loadTicketEvents(t.id).then((r) => {
      if (alive) setEvents(r.ok ? r.events : []);
    });
    return () => {
      alive = false;
    };
  }, [t.id, preview]);

  const dirty = status !== t.status || priority !== t.priority || assignee !== (t.assigned_to ?? "") || reply.trim().length > 0;

  function save() {
    start(async () => {
      const r = await ticketAction({
        id: t.id,
        status: status !== t.status ? status : null,
        priority: priority !== t.priority ? priority : null,
        reply: reply.trim() || null,
        assign: assignee && assignee !== t.assigned_to ? assignee : null,
        unassign: !assignee && !!t.assigned_to,
      });
      if (r.ok) {
        toast(reply.trim() ? "Resposta enviada ao estudante." : "Pedido atualizado.");
        setReply("");
        const h = await loadTicketEvents(t.id);
        if (h.ok) setEvents(h.events);
      } else toast(r.error, "error");
    });
  }

  const select = "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm";
  return (
    <section className="rounded-2xl bg-white ring-1 ring-slate-200/80" aria-label={`Pedido: ${t.subject}`}>
      <header className="border-b border-slate-100 px-5 py-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={STATUS_TONE[t.status]}>{TICKET_STATUS[t.status]}</Badge>
          <Badge tone={PRIORITY_TONE[t.priority]}>Prioridade {TICKET_PRIORITY[t.priority].toLowerCase()}</Badge>
          <Badge>{TICKET_CATEGORY[t.category] ?? t.category}</Badge>
        </div>
        <h2 className="mt-2 text-lg font-semibold">{t.subject}</h2>
        <p className="text-xs text-slate-500">
          {t.user_name ? `${t.user_name} · ` : ""}
          {t.user_email} · criado {formatDateTime(t.created_at)} · atualizado {formatDateTime(t.updated_at)}
        </p>
      </header>

      <div className="space-y-4 px-5 py-4">
        <div className="rounded-xl bg-nevoa px-4 py-3 text-sm leading-6 whitespace-pre-wrap">{t.message}</div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Histórico</h3>
          {events === null ? (
            <p className="mt-2 text-sm text-slate-400">{preview ? "Sem histórico na pré-visualização." : "A carregar…"}</p>
          ) : events.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Ainda sem respostas nem alterações.</p>
          ) : (
            <ol className="mt-2 space-y-2.5">
              {events.map((e) => (
                <li key={e.id} className="flex gap-3 text-sm">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${e.kind === "reply" ? "bg-eletrico" : "bg-slate-300"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-slate-500">
                      {e.actor_email ?? "Sistema"} · {formatDateTime(e.created_at)}
                    </span>
                    {e.kind === "reply" ? (
                      <span className="mt-1 block rounded-xl bg-aurora-50 px-3 py-2 whitespace-pre-wrap">{e.body}</span>
                    ) : (
                      <span className="block">{describe(e)}</span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-medium text-slate-500">
            Estado
            <select value={status} onChange={(e) => setStatus(e.target.value as TicketStatus)} className={`mt-1 ${select}`}>
              {(Object.keys(TICKET_STATUS) as TicketStatus[]).map((k) => (
                <option key={k} value={k}>
                  {TICKET_STATUS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-500">
            Prioridade
            <select value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)} className={`mt-1 ${select}`}>
              {(Object.keys(TICKET_PRIORITY) as TicketPriority[]).map((k) => (
                <option key={k} value={k}>
                  {TICKET_PRIORITY[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-500">
            Responsável
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={`mt-1 ${select}`}>
              <option value="">Sem responsável</option>
              {agents.map((a) => (
                <option key={a.user_id} value={a.user_id}>
                  {a.user_id === me ? `Eu (${a.email})` : a.email}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block text-xs font-medium text-slate-500">
          Resposta ao estudante (aparece na página Ajuda dele)
          <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={4} maxLength={4000} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Escreve a resposta…" />
        </label>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!t.assigned_to && (
            <button type="button" onClick={() => setAssignee(me)} className="h-10 rounded-xl px-3 text-sm font-semibold text-eletrico hover:bg-aurora-50">
              Atribuir a mim
            </button>
          )}
          <button onClick={save} disabled={!dirty || pending || preview} className="inline-flex h-10 items-center gap-2 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800 disabled:opacity-50">
            <Icon name="send" size={15} /> {pending ? "A guardar…" : reply.trim() ? "Responder e guardar" : "Guardar"}
          </button>
        </div>
      </div>
    </section>
  );
}

function describe(e: TicketEvent): string {
  const m = e.meta as Record<string, string | null>;
  if (e.kind === "status") return `Estado: ${TICKET_STATUS[m.from as TicketStatus] ?? m.from} → ${TICKET_STATUS[m.to as TicketStatus] ?? m.to}`;
  if (e.kind === "priority") return `Prioridade: ${TICKET_PRIORITY[m.from as TicketPriority] ?? m.from} → ${TICKET_PRIORITY[m.to as TicketPriority] ?? m.to}`;
  if (e.kind === "assign") return m.to ? `Atribuído a ${m.to}` : "Responsável retirado";
  return e.body ?? "";
}
