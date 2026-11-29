"use client";

import Link from "next/link";
import { useState } from "react";
import { updateTicket } from "@/app/admin/actions";
import { TICKET_CATEGORY, TICKET_STATUS, type AdminTicket, type TicketStatus } from "@/lib/admin/types";
import { Icon } from "@/components/ui/Icon";
import { FormError, Spinner, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";
import { Badge, formatDateTime, relativeTime } from "@/components/admin/ui";

const STATUS_TONE: Record<TicketStatus, "blue" | "amber" | "green"> = { open: "blue", in_progress: "amber", resolved: "green" };

export function TicketList({ tickets, nowIso }: { tickets: AdminTicket[]; nowIso: string }) {
  const now = new Date(nowIso);
  const [openId, setOpenId] = useState<string | null>(tickets[0]?.status === "open" ? tickets[0].id : null);

  if (tickets.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-aurora-50 text-eletrico">
          <Icon name="message" size={22} />
        </span>
        <h2 className="mt-4 text-base font-semibold">Sem pedidos aqui</h2>
        <p className="mt-1.5 text-sm text-slate-500">Quando um estudante pedir ajuda, aparece nesta lista.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {tickets.map((t) => {
        const open = openId === t.id;
        return (
          <li key={t.id} className={`rounded-2xl bg-white ring-1 transition ${open ? "ring-eletrico/40 shadow-[0_12px_30px_rgba(11,27,63,0.08)]" : "ring-slate-200/80"}`}>
            <button
              type="button"
              onClick={() => setOpenId(open ? null : t.id)}
              aria-expanded={open}
              className="flex w-full items-start gap-4 px-5 py-4 text-left"
            >
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${t.status === "open" ? "bg-eletrico" : t.status === "in_progress" ? "bg-amber-500" : "bg-slate-300"}`} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold">{t.subject}</span>
                  <Badge tone={STATUS_TONE[t.status]}>{TICKET_STATUS[t.status]}</Badge>
                  <Badge>{TICKET_CATEGORY[t.category] ?? t.category}</Badge>
                </span>
                <span className="mt-0.5 block truncate text-sm text-slate-500">
                  {t.user_name || t.user_email} · {relativeTime(t.created_at, now)}
                </span>
              </span>
              <Icon name="chevronDown" size={18} className={`mt-1 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
            </button>
            {open && <TicketDetail ticket={t} onDone={() => setOpenId(null)} />}
          </li>
        );
      })}
    </ul>
  );
}

function TicketDetail({ ticket, onDone }: { ticket: AdminTicket; onDone: () => void }) {
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState<TicketStatus>(ticket.status === "open" ? "resolved" : ticket.status);
  const save = useAction();

  return (
    <div className="animate-fade-in space-y-4 border-t border-slate-100 px-5 pb-5 pt-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <Link href={`/admin/users/${ticket.user_id}`} className="font-medium text-eletrico hover:underline">
          {ticket.user_email}
        </Link>
        <span>Enviado {formatDateTime(ticket.created_at)}</span>
      </div>
      <p className="whitespace-pre-wrap rounded-xl bg-nevoa px-4 py-3 text-sm leading-6">{ticket.message}</p>

      {ticket.admin_reply && (
        <div className="rounded-xl border-l-4 border-eletrico bg-aurora-50/60 px-4 py-3 text-sm">
          <p className="text-xs font-semibold text-eletrico">Resposta enviada {ticket.replied_at && formatDateTime(ticket.replied_at)}</p>
          <p className="mt-1 whitespace-pre-wrap leading-6">{ticket.admin_reply}</p>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.run(() => updateTicket(ticket.id, status, reply), onDone);
        }}
        className="space-y-3"
      >
        <FormError>{save.error}</FormError>
        <label htmlFor={`reply-${ticket.id}`} className="block text-sm font-medium">
          {ticket.admin_reply ? "Nova resposta (substitui a anterior)" : "Resposta ao estudante"}
          <span className="font-normal text-slate-400"> · opcional</span>
        </label>
        <Textarea id={`reply-${ticket.id}`} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} placeholder="Escreve a resposta que o estudante vai ver…" />
        <div className="flex flex-wrap items-center justify-end gap-2">
          <label htmlFor={`status-${ticket.id}`} className="text-sm text-slate-500">
            Estado
          </label>
          <select
            id={`status-${ticket.id}`}
            value={status}
            onChange={(e) => setStatus(e.target.value as TicketStatus)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-eletrico focus:ring-4 focus:ring-eletrico/15"
          >
            {Object.entries(TICKET_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button type="submit" disabled={save.pending} className={buttonStyles.primary}>
            {save.pending ? <Spinner /> : <Icon name="send" size={15} />}
            {reply.trim() ? "Responder e guardar" : "Guardar estado"}
          </button>
        </div>
      </form>
    </div>
  );
}
