"use client";

import { useState, type FormEvent } from "react";
import { createTicket } from "./actions";
import { Icon } from "@/components/ui/Icon";
import { Field, FormError, Input, PageHeader, Select, Spinner, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";
import { formatShortDate } from "@/lib/academic/format";

export type MyTicket = {
  id: string;
  category: string;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved";
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
};

const CATEGORIES = { ajuda: "Preciso de ajuda", erro: "Encontrei um erro", sugestao: "Tenho uma sugestão", conta: "Problema com a conta", outro: "Outro assunto" };
const STATUS = {
  open: { label: "Enviado", className: "bg-aurora-50 text-eletrico" },
  in_progress: { label: "Em análise", className: "bg-amber-50 text-amber-700" },
  resolved: { label: "Resolvido", className: "bg-emerald-50 text-emerald-700" },
};

export function SupportBoard({ tickets, available, preview }: { tickets: MyTicket[]; available: boolean; preview: boolean }) {
  const [category, setCategory] = useState("ajuda");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const send = useAction();

  function submit(e: FormEvent) {
    e.preventDefault();
    setSent(false);
    send.run(() => createTicket({ category, subject, message }), () => {
      setSubject("");
      setMessage("");
      setSent(true);
    });
  }

  return (
    <>
      <PageHeader title="Ajuda e suporte" description="Fala com a equipa AULORA: dúvidas, erros ou ideias para melhorar a plataforma." />

      <div className="grid gap-5 lg:grid-cols-5">
        <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6 lg:col-span-3">
          <h2 className="text-base font-semibold">Novo pedido</h2>
          <p className="mt-1 text-sm text-slate-500">Respondemos aqui mesmo, normalmente em 1 a 2 dias úteis.</p>

          {!available ? (
            <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">O suporte ainda não está disponível. Tenta mais tarde.</p>
          ) : (
            <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
              <FormError>{send.error}</FormError>
              {sent && (
                <p role="status" className="animate-fade-in flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  <Icon name="check" size={16} /> Pedido enviado. Vais ver a resposta nesta página.
                </p>
              )}
              {preview && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">No modo de pré-visualização os pedidos não são enviados.</p>}
              <Field label="Tipo de pedido" htmlFor="t-category">
                <Select id="t-category" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {Object.entries(CATEGORIES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Assunto" htmlFor="t-subject">
                <Input id="t-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} placeholder="Ex.: Não consigo adicionar o plano ao Planner" />
              </Field>
              <Field label="Mensagem" htmlFor="t-message" hint="Conta o que aconteceu e o que esperavas. Não partilhes palavras-passe.">
                <Textarea id="t-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} rows={5} />
              </Field>
              <div className="flex justify-end">
                <button type="submit" disabled={send.pending} className={buttonStyles.primary}>
                  {send.pending ? <Spinner /> : <Icon name="send" size={15} />} Enviar pedido
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="lg:col-span-2">
          <h2 className="mb-3 text-base font-semibold">Os teus pedidos</h2>
          {tickets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-aurora-50 text-eletrico">
                <Icon name="message" size={18} />
              </span>
              <p className="mt-3 text-sm font-medium">Ainda não enviaste pedidos</p>
              <p className="mt-1 text-xs text-slate-500">Quando enviares, acompanhas aqui o estado e a resposta.</p>
            </div>
          ) : (
            <ul className="stagger space-y-3">
              {tickets.map((t) => (
                <li key={t.id} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 text-sm font-semibold">{t.subject}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[t.status].className}`}>{STATUS[t.status].label}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">Enviado a {formatShortDate(t.created_at)}</p>
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-slate-600">{t.message}</p>
                  {t.admin_reply && (
                    <div className="mt-3 rounded-xl border-l-4 border-eletrico bg-aurora-50/60 px-3 py-2.5">
                      <p className="text-xs font-semibold text-eletrico">Resposta da equipa AULORA</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{t.admin_reply}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
