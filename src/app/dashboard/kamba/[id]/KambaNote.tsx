"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/dashboard/Markdown";
import { DeleteButton, FormError, Select, Spinner, buttonStyles, useAction } from "@/components/dashboard/ui";
import type { KambaCard, KambaDate, KambaExercise } from "@/lib/kamba/result";
import { KambaChat, type KambaChatMessage } from "./KambaChat";
import { kambaAddDate, kambaDelete, kambaSaveCards, kambaSetSubject, kambaShare, kambaUnshare } from "../actions";

export type KambaNoteData = {
  id: string;
  title: string;
  subject_id: string | null;
  explanation: string;
  summary: string[];
  exercises: KambaExercise[];
  cards: KambaCard[];
  dates: KambaDate[];
  share_code: string | null;
  views: number;
};
type Subject = { id: string; name: string; color: string | null };

const KIND = {
  test: { label: "Teste", icon: "book" as const, where: "Disciplinas" },
  task: { label: "Trabalho", icon: "tasks" as const, where: "Tarefas" },
  event: { label: "Evento", icon: "calendar" as const, where: "Planner" },
};
const dateFmt = new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

export function KambaNote({
  note,
  subjects,
  decks,
  siteUrl,
  chat,
  chatAvailable,
}: {
  note: KambaNoteData;
  subjects: Subject[];
  decks: { id: string; title: string }[];
  siteUrl: string;
  chat: KambaChatMessage[];
  chatAvailable: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"explain" | "exercises" | "cards">("explain");
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [chosen, setChosen] = useState<number[]>(note.cards.map((_, i) => i));
  const [deckId, setDeckId] = useState("");
  const [cardsMsg, setCardsMsg] = useState<{ deckId: string; added: number } | null>(null);
  const [added, setAdded] = useState<Record<number, boolean>>({});
  const [dateSubject, setDateSubject] = useState<Record<number, string>>({});
  const [copied, setCopied] = useState(false);
  const cards = useAction();
  const dates = useAction();
  const share = useAction();
  const del = useAction();
  const subj = useAction();

  const link = note.share_code ? `${siteUrl}/k/${note.share_code}` : "";
  const waText = encodeURIComponent(`📚 ${note.title} — explicado pelo Kamba da AULORA. Vê aqui: ${link}`);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sem permissão: o link fica visível para copiar à mão */
    }
  }

  const tabs = [
    { id: "explain" as const, label: "Explicação" },
    { id: "exercises" as const, label: `Exercícios (${note.exercises.length})` },
    { id: "cards" as const, label: `Cartões (${note.cards.length})` },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/kamba" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-noite">
          <Icon name="chevronLeft" size={16} /> Kamba
        </Link>
        <Link href="/dashboard/kamba" className={buttonStyles.secondary}>
          <Icon name="camera" size={16} /> Nova foto
        </Link>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-eletrico">Explicado pelo Kamba</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{note.title}</h1>
        {subjects.length > 0 && (
          <div className="mt-3 w-full max-w-xs">
            <Select
              aria-label="Disciplina"
              value={note.subject_id ?? ""}
              disabled={subj.pending}
              onChange={(e) => subj.run(() => kambaSetSubject(note.id, e.target.value || null), () => router.refresh())}
            >
              <option value="">Sem disciplina</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {/* Datas encontradas no quadro */}
      {note.dates.length > 0 && (
        <section className="animate-fade-up rounded-2xl bg-amber-50 p-5 ring-1 ring-amber-200/70">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <Icon name="calendar" size={16} /> O Kamba encontrou {note.dates.length === 1 ? "uma data" : `${note.dates.length} datas`} na foto
          </h2>
          <FormError>{dates.error}</FormError>
          <ul className="mt-3 space-y-2">
            {note.dates.map((d, i) => {
              const k = KIND[d.kind];
              const needsSubject = d.kind === "test" && !note.subject_id;
              return (
                <li key={i} className="flex flex-wrap items-center gap-3 rounded-xl bg-white px-4 py-3 ring-1 ring-amber-200/60">
                  <Icon name={k.icon} size={17} className="text-amber-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{d.title}</p>
                    <p className="text-xs text-slate-500">
                      {k.label} · {dateFmt.format(new Date(`${d.date}T12:00:00Z`))}
                      {d.time ? ` · ${d.time}` : ""}
                    </p>
                  </div>
                  {needsSubject && !added[i] && (
                    <div className="w-44">
                      <Select aria-label="Disciplina do teste" value={dateSubject[i] ?? ""} onChange={(e) => setDateSubject((m) => ({ ...m, [i]: e.target.value }))}>
                        <option value="">Disciplina…</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                  {added[i] ? (
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700">
                      <Icon name="check" size={15} /> Em {k.where}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={dates.pending || (needsSubject && !dateSubject[i])}
                      onClick={() => dates.run(() => kambaAddDate(note.id, i, dateSubject[i] || null), () => setAdded((m) => ({ ...m, [i]: true })))}
                      className={buttonStyles.primary}
                    >
                      <Icon name="plus" size={15} /> Adicionar
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Separadores */}
          <div className="flex gap-1 rounded-2xl bg-white p-1 ring-1 ring-slate-200/80" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${tab === t.id ? "bg-noite text-white" : "text-slate-500 hover:bg-nevoa hover:text-noite"}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "explain" && (
            <article className="animate-fade-in rounded-3xl bg-white p-6 ring-1 ring-slate-200/80 md:p-8">
              <div className="text-[15px] leading-7">
                <Markdown text={note.explanation} />
              </div>
            </article>
          )}

          {tab === "exercises" && (
            <ol className="animate-fade-in space-y-3">
              {note.exercises.map((ex, i) => (
                <li key={i} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Exercício {i + 1} · {["Fácil", "Médio", "Desafio", "Extra", "Extra"][i]}
                  </p>
                  <div className="mt-2 text-sm font-medium [&_p]:my-1">
                    <Markdown text={ex.question} />
                  </div>
                  {open[i] ? (
                    <div className="animate-fade-up mt-3 rounded-xl bg-nevoa p-4 text-sm [&_p]:my-1">
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">Resolução</p>
                      <Markdown text={ex.solution} />
                    </div>
                  ) : (
                    <button type="button" onClick={() => setOpen((o) => ({ ...o, [i]: true }))} className={`${buttonStyles.secondary} mt-3`}>
                      <Icon name="eye" size={15} /> Ver resolução
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}

          {tab === "cards" && (
            <section className="animate-fade-in rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
              {cardsMsg ? (
                <div className="flex flex-col items-center py-6 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                    <Icon name="check" size={22} />
                  </span>
                  <p className="mt-3 font-semibold">{cardsMsg.added} cartões guardados na Revisão</p>
                  <Link href={`/dashboard/review/study?deck=${cardsMsg.deckId}`} className={`${buttonStyles.primary} mt-4`}>
                    <Icon name="cards" size={16} /> Estudar agora
                  </Link>
                </div>
              ) : (
                <>
                  <ul className="space-y-2">
                    {note.cards.map((c, i) => (
                      <li key={i}>
                        <label className={`flex cursor-pointer gap-3 rounded-xl p-3 ring-1 transition ${chosen.includes(i) ? "ring-eletrico/30" : "opacity-60 ring-slate-200"}`}>
                          <input
                            type="checkbox"
                            checked={chosen.includes(i)}
                            onChange={(e) => setChosen((l) => (e.target.checked ? [...l, i] : l.filter((x) => x !== i)))}
                            className="mt-1 h-4 w-4 shrink-0 accent-eletrico"
                          />
                          <span className="min-w-0 flex-1 text-sm [&_p]:my-0">
                            <span className="block font-medium">
                              <Markdown text={c.front} />
                            </span>
                            <span className="mt-1 block text-slate-600">
                              <Markdown text={c.back} />
                            </span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <FormError>{cards.error}</FormError>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <div className="min-w-48 flex-1">
                      <Select aria-label="Baralho" value={deckId} onChange={(e) => setDeckId(e.target.value)}>
                        <option value="">Novo baralho: {note.title.slice(0, 40)}</option>
                        {decks.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <button
                      type="button"
                      disabled={!chosen.length || cards.pending}
                      onClick={() =>
                        cards.run(async () => {
                          const r = await kambaSaveCards(note.id, chosen, deckId || null);
                          if (r.ok) setCardsMsg({ deckId: r.deckId, added: r.added });
                          return r;
                        })
                      }
                      className={buttonStyles.primary}
                    >
                      {cards.pending ? <Spinner /> : <Icon name="cards" size={16} />} Guardar {chosen.length} na Revisão
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          <KambaChat noteId={note.id} initial={chat} available={chatAvailable} />
        </div>

        <aside className="space-y-5">
          {/* Resumo */}
          {note.summary.length > 0 && (
            <section className="rounded-2xl bg-noite p-5 text-white">
              <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-eletrico-claro">Em resumo</h2>
              <ul className="mt-3 space-y-2.5">
                {note.summary.map((s, i) => (
                  <li key={i} className="flex gap-2.5 text-sm leading-6 text-slate-200 [&_p]:my-0">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-eletrico-claro" />
                    <span className="min-w-0">
                      <Markdown text={s} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Partilhar com a turma */}
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Icon name="share" size={17} className="text-eletrico" /> Partilhar com a turma
            </h2>
            <p className="mt-1 text-sm text-slate-500">Os colegas veem a explicação e o resumo, mesmo sem conta. O teu nome não aparece.</p>
            <FormError>{share.error}</FormError>
            {note.share_code ? (
              <div className="mt-4 space-y-2">
                <a
                  href={`https://wa.me/?text=${waText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-semibold text-white transition hover:brightness-95"
                >
                  <Icon name="message" size={16} /> Enviar no WhatsApp
                </a>
                <button type="button" onClick={copy} className={`${buttonStyles.secondary} w-full`}>
                  <Icon name={copied ? "check" : "share"} size={15} /> {copied ? "Link copiado!" : "Copiar link"}
                </button>
                <p className="break-all text-xs text-slate-400">{link}</p>
                <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                  <span>{note.views} {note.views === 1 ? "visita" : "visitas"}</span>
                  <button type="button" onClick={() => share.run(() => kambaUnshare(note.id), () => router.refresh())} className="font-medium text-red-600 hover:underline">
                    Desligar link
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" disabled={share.pending} onClick={() => share.run(() => kambaShare(note.id), () => router.refresh())} className={`${buttonStyles.primary} mt-4 w-full`}>
                {share.pending ? <Spinner /> : <Icon name="share" size={16} />} Criar link para a turma
              </button>
            )}
          </section>

          <div className="px-1">
            <FormError>{del.error}</FormError>
            <DeleteButton pending={del.pending} label="Apagar explicação" onConfirm={() => del.run(() => kambaDelete(note.id), () => router.replace("/dashboard/kamba"))} />
          </div>
        </aside>
      </div>
    </>
  );
}
