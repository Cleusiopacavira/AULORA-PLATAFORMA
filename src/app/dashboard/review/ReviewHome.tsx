"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { EmptyState, PageHeader, SubjectDot, buttonStyles } from "@/components/dashboard/ui";
import type { DeckSummary, ReviewStats } from "@/lib/review/queries";
import { DeckModal, type SubjectOption } from "./DeckModal";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Stat({ icon, label, value, detail, accent = false }: { icon: IconName; label: string; value: string; detail: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${accent ? "bg-amber-50 text-amber-600" : "bg-aurora-50 text-eletrico"}`}>
          <Icon name={icon} size={17} />
        </span>
      </div>
      <p className="mt-4 font-display text-3xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}

export function ReviewHome({
  decks,
  stats,
  subjects,
  available,
  preview,
}: {
  decks: DeckSummary[];
  stats: ReviewStats;
  subjects: SubjectOption[];
  available: boolean;
  preview: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const newDeckButton = (
    <button type="button" onClick={() => setCreating(true)} disabled={!available} className={buttonStyles.primary}>
      <Icon name="plus" size={16} /> Novo baralho
    </button>
  );

  return (
    <>
      <PageHeader title="Revisão" description="Cartões de estudo com repetição espaçada: revês cada ideia mesmo antes de a esqueceres." action={newDeckButton} />

      {!available && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">O módulo de revisão ainda está a ser preparado. Volta mais tarde.</p>
      )}
      {preview && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Modo de pré-visualização: baralhos de exemplo, nada é gravado.</p>}

      {/* Para rever hoje */}
      <section className="relative isolate overflow-hidden rounded-3xl bg-noite px-6 py-7 text-white md:px-9">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-eletrico-claro">Para rever hoje</p>
            <p className="mt-2 font-display text-4xl font-semibold">
              {stats.dueNow}
              <span className="ml-2 text-base font-medium text-slate-300">{stats.dueNow === 1 ? "cartão" : "cartões"}</span>
            </p>
            <p className="mt-1.5 text-sm text-slate-300">
              {stats.dueNow
                ? `Cerca de ${Math.max(1, Math.round((stats.dueNow * 8) / 60))} min. Respondes de memória e dizes como correu.`
                : stats.totalCards
                  ? "Está tudo em dia. Volta amanhã para continuar."
                  : "Cria um baralho e adiciona cartões para começar."}
            </p>
          </div>
          {stats.dueNow > 0 && (
            <Link
              href="/dashboard/review/study"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-eletrico px-6 text-sm font-semibold text-white transition hover:bg-eletrico-claro"
            >
              <Icon name="cards" size={18} /> Começar revisão
            </Link>
          )}
        </div>
      </section>

      <div className="stagger grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat icon="flame" accent label="Sequência" value={plural(stats.streak, "dia", "dias")} detail={stats.streak ? "seguidos a rever" : "Revê hoje para começar"} />
        <Stat icon="check" label="Revistos hoje" value={String(stats.reviewedToday)} detail={stats.reviewedToday === 1 ? "cartão" : "cartões"} />
        <div className="col-span-2 lg:col-span-1">
          <Stat icon="cards" label="Cartões" value={String(stats.totalCards)} detail={plural(decks.length, "baralho", "baralhos")} />
        </div>
      </div>

      {/* Baralhos */}
      <section>
        <h2 className="mb-3 text-base font-semibold">Os teus baralhos</h2>
        {decks.length === 0 ? (
          <EmptyState
            icon="cards"
            title="Ainda sem baralhos"
            description="Cria um baralho por tema (ex.: “Derivadas”) e deixa a AULORA AI gerar os cartões a partir dos teus apontamentos."
            action={newDeckButton}
          />
        ) : (
          <ul className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {decks.map((d) => {
              const subject = d.subject_id ? subjectMap.get(d.subject_id) : undefined;
              const learned = d.total ? Math.round(((d.total - d.fresh) / d.total) * 100) : 0;
              return (
                <li key={d.id} className="flex flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 transition hover:shadow-[0_12px_30px_rgba(11,27,63,0.08)]">
                  <Link href={`/dashboard/review/${d.id}`} className="group flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold group-hover:text-eletrico">{d.title}</h3>
                      {d.due > 0 && <span className="shrink-0 rounded-full bg-aurora-50 px-2.5 py-1 text-xs font-semibold text-eletrico">{d.due} para rever</span>}
                    </div>
                    {subject && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <SubjectDot color={subject.color} /> {subject.name}
                      </p>
                    )}
                    {d.description && <p className="mt-2 line-clamp-2 text-sm text-slate-500">{d.description}</p>}
                    <div className="mt-4">
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>{plural(d.total, "cartão", "cartões")}</span>
                        <span>{learned}% estudado</span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-nevoa" aria-hidden>
                        <div className="h-1.5 rounded-full bg-eletrico transition-all" style={{ width: `${learned}%` }} />
                      </div>
                    </div>
                  </Link>
                  <div className="mt-4 flex gap-2">
                    {d.due > 0 ? (
                      <Link href={`/dashboard/review/study?deck=${d.id}`} className={`${buttonStyles.primary} flex-1`}>
                        Estudar
                      </Link>
                    ) : (
                      <Link href={`/dashboard/review/${d.id}`} className={`${buttonStyles.secondary} flex-1`}>
                        {d.total ? "Abrir" : "Adicionar cartões"}
                      </Link>
                    )}
                    {d.total >= 4 && (
                      <Link href={`/dashboard/review/quiz?deck=${d.id}`} className={buttonStyles.secondary}>
                        Quiz
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {creating && <DeckModal open onClose={() => setCreating(false)} subjects={subjects} />}
    </>
  );
}
