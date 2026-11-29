"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/dashboard/Markdown";
import { FormError, buttonStyles } from "@/components/dashboard/ui";
import type { ReviewCard } from "@/lib/review/queries";
import { RATINGS, intervalLabel, nextInterval, type Rating } from "@/lib/review/srs";
import { reviewCard } from "../actions";

const RATING_STYLE: Record<Rating, string> = {
  1: "bg-red-50 text-red-700 ring-red-200 hover:bg-red-100",
  2: "bg-amber-50 text-amber-800 ring-amber-200 hover:bg-amber-100",
  3: "bg-aurora-50 text-eletrico ring-eletrico/30 hover:bg-aurora-100",
  4: "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100",
};

export function StudySession({
  cards,
  deckTitle,
  deckId,
  preview,
}: {
  cards: ReviewCard[];
  deckTitle: string | null;
  deckId: string | null;
  preview: boolean;
}) {
  const router = useRouter();
  const [queue, setQueue] = useState<ReviewCard[]>(cards);
  const [flipped, setFlipped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(0);
  const [tally, setTally] = useState<Record<Rating, number>>({ 1: 0, 2: 0, 3: 0, 4: 0 });
  const total = cards.length;
  const card = queue[0];
  const back = deckId ? `/dashboard/review/${deckId}` : "/dashboard/review";

  const answer = useCallback(
    async (rating: Rating) => {
      if (!card || saving) return;
      setSaving(true);
      setError("");
      try {
        if (!preview) {
          const r = await reviewCard(card.id, rating);
          if (!r.ok) throw new Error(r.error);
        }
        setTally((t) => ({ ...t, [rating]: t[rating] + 1 }));
        setQueue((q) => {
          const [first, ...rest] = q;
          // Errei: volta no fim desta sessão, já como cartão "a reaprender".
          return rating === 1 ? [...rest, { ...first, reps: 0, interval_days: 0 }] : rest;
        });
        if (rating !== 1) setDone((d) => d + 1);
        setFlipped(false);
      } catch (e) {
        setError((e as Error).message || "Sem ligação ao servidor. Tenta novamente.");
      } finally {
        setSaving(false);
      }
    },
    [card, saving, preview]
  );

  // Atalhos: Espaço/Enter vira; 1–4 respondem.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(e.target.tagName)) return;
      if (!flipped && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        void answer(Number(e.key) as Rating);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, answer]);

  const header = (
    <div className="flex items-center justify-between gap-3">
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-noite">
        <Icon name="chevronLeft" size={16} /> {deckTitle ?? "Revisão"}
      </Link>
      {total > 0 && (
        <span className="text-sm font-medium text-slate-500">
          {Math.min(done, total)}/{total}
        </span>
      )}
    </div>
  );

  if (total === 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {header}
        <div className="flex flex-col items-center rounded-3xl bg-white px-6 py-14 text-center ring-1 ring-slate-200/80">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Icon name="check" size={26} />
          </span>
          <h1 className="mt-4 text-xl font-semibold">Nada para rever agora</h1>
          <p className="mt-1.5 max-w-sm text-sm text-slate-500">Os teus cartões estão em dia. Volta amanhã, ou cria cartões novos.</p>
          <Link href={back} className={`${buttonStyles.primary} mt-6`}>
            Voltar
          </Link>
        </div>
      </div>
    );
  }

  if (!card) {
    const reviewed = tally[1] + tally[2] + tally[3] + tally[4];
    const firstTry = total ? Math.round(((total - tally[1]) / total) * 100) : 0;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {header}
        <div className="animate-scale-in flex flex-col items-center rounded-3xl bg-noite px-6 py-12 text-center text-white">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-eletrico text-white">
            <Icon name="check" size={26} />
          </span>
          <h1 className="mt-4 text-2xl font-semibold">Revisão concluída!</h1>
          <p className="mt-2 text-sm text-slate-300">
            {total} {total === 1 ? "cartão" : "cartões"} · {reviewed} respostas · {Math.max(0, firstTry)}% à primeira
          </p>
          <div className="mt-6 grid w-full max-w-sm grid-cols-4 gap-2 text-center">
            {RATINGS.map((r) => (
              <div key={r.value} className="rounded-xl bg-white/10 px-2 py-3">
                <p className="font-display text-xl font-semibold">{tally[r.value]}</p>
                <p className="text-[11px] text-slate-300">{r.label}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                router.push(back);
                router.refresh();
              }}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-eletrico px-5 text-sm font-semibold text-white hover:bg-eletrico-claro"
            >
              Terminar
            </button>
            {deckId && total >= 4 && (
              <Link href={`/dashboard/review/quiz?deck=${deckId}`} className="inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 hover:bg-white/10">
                Fazer um quiz
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const progress = total ? (Math.min(done, total) / total) * 100 : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {header}
      <div className="h-1.5 rounded-full bg-white ring-1 ring-slate-200/80" aria-hidden>
        <div className="h-1.5 rounded-full bg-eletrico transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>
      {preview && <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">Pré-visualização: as respostas não são guardadas.</p>}

      {/* Cartão */}
      <div
        key={`${card.id}-${queue.length}`}
        className="animate-scale-in flex min-h-[320px] flex-col rounded-3xl bg-white p-6 shadow-[0_20px_60px_rgba(11,27,63,0.08)] ring-1 ring-slate-200/80 md:p-10"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
          {card.reps === 0 ? (card.last_reviewed_at ? "A reaprender" : "Novo") : "Revisão"}
        </p>
        <div className="mt-4 flex-1 text-lg font-medium leading-relaxed md:text-xl [&_p]:my-0">
          <Markdown text={card.front} />
        </div>
        {flipped && (
          <div className="animate-fade-up mt-6 border-t border-dashed border-slate-200 pt-6 text-base leading-relaxed text-slate-700 [&_p]:my-0">
            <Markdown text={card.back} />
          </div>
        )}
      </div>

      <FormError>{error}</FormError>

      {!flipped ? (
        <button type="button" onClick={() => setFlipped(true)} className={`${buttonStyles.primary} h-14 w-full text-base`}>
          Mostrar resposta <span className="hidden text-xs font-normal text-white/70 sm:inline">(Espaço)</span>
        </button>
      ) : (
        <div>
          <p className="mb-2 text-center text-sm text-slate-500">Como correu?</p>
          <div className="grid grid-cols-4 gap-2">
            {RATINGS.map((r) => (
              <button
                key={r.value}
                type="button"
                disabled={saving}
                onClick={() => answer(r.value)}
                className={`flex h-16 flex-col items-center justify-center rounded-2xl text-sm font-semibold ring-1 ring-inset transition disabled:opacity-60 ${RATING_STYLE[r.value]}`}
              >
                {r.label}
                <span className="mt-0.5 text-[11px] font-medium opacity-75">{intervalLabel(nextInterval(card, r.value))}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 hidden text-center text-xs text-slate-400 sm:block">Atalhos: 1 Errei · 2 Difícil · 3 Bem · 4 Fácil</p>
        </div>
      )}
    </div>
  );
}
