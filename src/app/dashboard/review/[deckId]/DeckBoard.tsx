"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/dashboard/Markdown";
import { Field, FormError, Modal, PageHeader, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";
import type { Deck, ReviewCard } from "@/lib/review/queries";
import { MIN_QUIZ_CARDS, REVIEW_LIMITS } from "@/lib/review/cards";
import { intervalLabel } from "@/lib/review/srs";
import { deleteCard, saveCard } from "../actions";
import { DeckModal, type SubjectOption } from "../DeckModal";
import { AiGenerator } from "./AiGenerator";

const dayFmt = new Intl.DateTimeFormat("pt-PT", { timeZone: "Africa/Luanda", day: "numeric", month: "short" });

function nextLabel(card: ReviewCard, nowIso: string) {
  if (card.reps === 0 && !card.last_reviewed_at) return { text: "Novo", tone: "new" as const };
  if (card.due_at <= nowIso) return { text: "Para rever", tone: "due" as const };
  return { text: `${dayFmt.format(new Date(card.due_at))} · ${intervalLabel(card.interval_days)}`, tone: "later" as const };
}

export function DeckBoard({
  deck,
  cards,
  subjects,
  nowIso,
  preview,
}: {
  deck: Deck;
  cards: ReviewCard[];
  subjects: SubjectOption[];
  nowIso: string;
  preview: boolean;
}) {
  const router = useRouter();
  const [editingDeck, setEditingDeck] = useState(false);
  const [cardModal, setCardModal] = useState<ReviewCard | "new" | null>(null);
  const [showAi, setShowAi] = useState(cards.length === 0);
  const [reveal, setReveal] = useState(false);
  const remove = useAction();
  const subject = subjects.find((s) => s.id === deck.subject_id);
  const due = cards.filter((c) => c.due_at <= nowIso).length;
  const full = cards.length >= REVIEW_LIMITS.cardsPerDeck;

  return (
    <>
      <div>
        <Link href="/dashboard/review" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-noite">
          <Icon name="chevronLeft" size={16} /> Revisão
        </Link>
      </div>
      <PageHeader
        title={deck.title}
        description={[subject?.name, `${cards.length} ${cards.length === 1 ? "cartão" : "cartões"}`, deck.description].filter(Boolean).join(" · ")}
        action={
          <>
            <button type="button" onClick={() => setEditingDeck(true)} disabled={preview} className={buttonStyles.secondary}>
              <Icon name="pencil" size={15} /> Editar
            </button>
            {cards.length >= MIN_QUIZ_CARDS && (
              <Link href={`/dashboard/review/quiz?deck=${deck.id}`} className={buttonStyles.secondary}>
                Quiz
              </Link>
            )}
            {due > 0 && (
              <Link href={`/dashboard/review/study?deck=${deck.id}`} className={buttonStyles.primary}>
                <Icon name="cards" size={16} /> Estudar {due}
              </Link>
            )}
          </>
        }
      />

      {/* Gerar com IA */}
      <section className="rounded-2xl bg-white ring-1 ring-slate-200/80">
        <button
          type="button"
          onClick={() => setShowAi((v) => !v)}
          aria-expanded={showAi}
          className="flex w-full items-center gap-3 p-5 text-left md:px-6"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-noite text-eletrico-claro">
            <Icon name="sparkles" size={19} />
          </span>
          <span className="flex-1">
            <span className="block text-base font-semibold">Gerar cartões com a AULORA AI</span>
            <span className="block text-sm text-slate-500">Cola os teus apontamentos ou escreve um tema. Revês tudo antes de guardar.</span>
          </span>
          <Icon name="chevronDown" size={18} className={`text-slate-400 transition ${showAi ? "rotate-180" : ""}`} />
        </button>
        {showAi && (
          <div className="border-t border-slate-100 p-5 md:px-6">
            <AiGenerator deckId={deck.id} disabled={preview || full} onSaved={() => router.refresh()} />
          </div>
        )}
      </section>

      {/* Cartões */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Cartões</h2>
          <div className="flex gap-2">
            {cards.length > 0 && (
              <button type="button" onClick={() => setReveal((v) => !v)} className={buttonStyles.ghost}>
                <Icon name={reveal ? "eyeOff" : "eye"} size={16} /> {reveal ? "Esconder respostas" : "Mostrar respostas"}
              </button>
            )}
            <button type="button" onClick={() => setCardModal("new")} disabled={preview || full} className={buttonStyles.secondary}>
              <Icon name="plus" size={16} /> Novo cartão
            </button>
          </div>
        </div>
        <FormError>{remove.error}</FormError>
        {cards.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-sm text-slate-500">
            Este baralho ainda não tem cartões. Gera-os com a AI ou cria o primeiro à mão.
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {cards.map((c) => {
              const next = nextLabel(c, nowIso);
              return (
                <li key={c.id} className="group flex flex-col rounded-2xl bg-white p-4 ring-1 ring-slate-200/80">
                  <div className="text-sm font-medium [&_p]:my-0">
                    <Markdown text={c.front} />
                  </div>
                  {reveal && (
                    <div className="mt-2 border-t border-dashed border-slate-200 pt-2 text-sm text-slate-600 [&_p]:my-0">
                      <Markdown text={c.back} />
                    </div>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        next.tone === "due" ? "bg-aurora-50 text-eletrico" : next.tone === "new" ? "bg-emerald-50 text-emerald-700" : "bg-nevoa text-slate-500"
                      }`}
                    >
                      {next.text}
                    </span>
                    <span className="flex gap-1 opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                      <button type="button" onClick={() => setCardModal(c)} disabled={preview} aria-label="Editar cartão" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-nevoa hover:text-noite">
                        <Icon name="pencil" size={15} />
                      </button>
                      <button
                        type="button"
                        disabled={preview || remove.pending}
                        onClick={() => remove.run(() => deleteCard(c.id), () => router.refresh())}
                        aria-label="Apagar cartão"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {editingDeck && (
        <DeckModal open deck={deck} subjects={subjects} onClose={() => setEditingDeck(false)} onDeleted={() => router.replace("/dashboard/review")} />
      )}
      {cardModal && <CardModal deckId={deck.id} card={cardModal === "new" ? undefined : cardModal} onClose={() => setCardModal(null)} />}
    </>
  );
}

function CardModal({ deckId, card, onClose }: { deckId: string; card?: ReviewCard; onClose: () => void }) {
  const router = useRouter();
  const [front, setFront] = useState(card?.front ?? "");
  const [back, setBack] = useState(card?.back ?? "");
  const [again, setAgain] = useState(false);
  const save = useAction();

  function submit(e: FormEvent) {
    e.preventDefault();
    save.run(
      () => saveCard({ id: card?.id, deckId, front, back }),
      () => {
        router.refresh();
        if (!card && again) {
          setFront("");
          setBack("");
          document.getElementById("card-front")?.focus();
        } else onClose();
      }
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={card ? "Editar cartão" : "Novo cartão"}
      description="Fórmulas entre $…$, por exemplo $x^2$."
      footer={
        <>
          {!card && (
            <label className="mr-auto flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} className="h-4 w-4 accent-eletrico" />
              Criar outro a seguir
            </label>
          )}
          <button type="button" onClick={onClose} className={buttonStyles.ghost}>
            Cancelar
          </button>
          <button type="submit" form="card-form" disabled={save.pending} className={buttonStyles.primary}>
            Guardar
          </button>
        </>
      }
    >
      <form id="card-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError>{save.error}</FormError>
        <Field label="Pergunta (frente)" htmlFor="card-front">
          <Textarea id="card-front" value={front} onChange={(e) => setFront(e.target.value)} maxLength={REVIEW_LIMITS.frontMax} rows={3} autoFocus />
        </Field>
        <Field label="Resposta (verso)" htmlFor="card-back">
          <Textarea id="card-back" value={back} onChange={(e) => setBack(e.target.value)} maxLength={REVIEW_LIMITS.backMax} rows={4} />
        </Field>
        {(front || back) && (
          <div className="rounded-xl bg-nevoa p-3 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Pré-visualização</p>
            <div className="mt-1 font-medium [&_p]:my-0">
              <Markdown text={front || "…"} />
            </div>
            <div className="mt-1 text-slate-600 [&_p]:my-0">
              <Markdown text={back || "…"} />
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
