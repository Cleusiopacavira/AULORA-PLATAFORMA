"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/dashboard/Markdown";
import { buttonStyles } from "@/components/dashboard/ui";
import { MIN_QUIZ_CARDS, buildQuiz, type QuizQuestion } from "@/lib/review/cards";

const LETTERS = ["A", "B", "C", "D"];
const SIZES = [5, 10, 20];

type Card = { id: string; front: string; back: string };

export function QuizRunner({ deck, cards }: { deck: { id: string; title: string }; cards: Card[] }) {
  const [size, setSize] = useState(10);
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState<QuizQuestion[]>([]);
  const back = `/dashboard/review/${deck.id}`;
  const q = questions?.[index];

  function start(n = size) {
    // As perguntas são baralhadas no browser, por isso só se criam depois de carregar a página.
    setQuestions(buildQuiz(cards, n));
    setIndex(0);
    setPicked(null);
    setScore(0);
    setMissed([]);
  }

  function choose(i: number) {
    if (!q || picked !== null) return;
    setPicked(i);
    if (i === q.answer) setScore((s) => s + 1);
    else setMissed((m) => [...m, q]);
  }

  function next() {
    setPicked(null);
    setIndex((i) => i + 1);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!q) return;
      const n = ["1", "2", "3", "4", "a", "b", "c", "d"].indexOf(e.key.toLowerCase());
      if (picked === null && n >= 0) choose(n % 4);
      else if (picked !== null && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        next();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const header = (
    <div className="flex items-center justify-between gap-3">
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-noite">
        <Icon name="chevronLeft" size={16} /> {deck.title}
      </Link>
      {questions && q && (
        <span className="text-sm font-medium text-slate-500">
          {index + 1}/{questions.length}
        </span>
      )}
    </div>
  );

  // Escolher o tamanho do quiz
  if (!questions) {
    const enough = new Set(cards.map((c) => c.back.trim().toLocaleLowerCase("pt"))).size >= MIN_QUIZ_CARDS;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {header}
        <div className="rounded-3xl bg-white p-6 text-center ring-1 ring-slate-200/80 md:p-10">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-aurora-50 text-eletrico">
            <Icon name="sparkles" size={24} />
          </span>
          <h1 className="mt-4 text-2xl font-semibold">Quiz: {deck.title}</h1>
          {enough ? (
            <>
              <p className="mt-2 text-sm text-slate-500">Escolha múltipla com as respostas dos teus cartões. Não altera o teu plano de revisão.</p>
              <div className="mt-6 flex justify-center gap-2" role="radiogroup" aria-label="Número de perguntas">
                {SIZES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={size === n}
                    onClick={() => setSize(n)}
                    disabled={n > cards.length && n !== SIZES[0]}
                    className={`h-11 rounded-xl px-5 text-sm font-semibold ring-1 ring-inset transition disabled:opacity-40 ${
                      size === n ? "bg-noite text-white ring-noite" : "text-slate-600 ring-slate-200 hover:bg-nevoa"
                    }`}
                  >
                    {n} perguntas
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => start()} className={`${buttonStyles.primary} mt-6 h-12 px-8`}>
                Começar
              </button>
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-500">
              Para fazer um quiz, o baralho precisa de pelo menos {MIN_QUIZ_CARDS} cartões com respostas diferentes.
            </p>
          )}
        </div>
      </div>
    );
  }

  // Resultado
  if (!q) {
    const pct = questions.length ? Math.round((score / questions.length) * 100) : 0;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {header}
        <div className="animate-scale-in rounded-3xl bg-noite px-6 py-10 text-center text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-eletrico-claro">Resultado</p>
          <p className="mt-2 font-display text-5xl font-semibold">
            {score}
            <span className="text-2xl text-slate-400">/{questions.length}</span>
          </p>
          <p className="mt-2 text-sm text-slate-300">
            {pct >= 90 ? "Excelente! Estás preparado." : pct >= 70 ? "Muito bem. Revê as que falhaste." : pct >= 50 ? "Vais no bom caminho. Mais uma revisão e chegas lá." : "Continua a rever os cartões e tenta outra vez."}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => start(questions.length)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-eletrico px-5 text-sm font-semibold hover:bg-eletrico-claro">
              <Icon name="refresh" size={16} /> Repetir
            </button>
            <Link href={back} className="inline-flex h-11 items-center rounded-xl px-5 text-sm font-semibold ring-1 ring-inset ring-white/25 hover:bg-white/10">
              Voltar ao baralho
            </Link>
          </div>
        </div>
        {missed.length > 0 && (
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
            <h2 className="text-base font-semibold">Para rever</h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {missed.map((m) => (
                <li key={m.cardId} className="py-3 text-sm [&_p]:my-0">
                  <div className="font-medium">
                    <Markdown text={m.prompt} />
                  </div>
                  <div className="mt-1 text-emerald-700">
                    <Markdown text={m.options[m.answer]} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {header}
      <div className="h-1.5 rounded-full bg-white ring-1 ring-slate-200/80" aria-hidden>
        <div className="h-1.5 rounded-full bg-eletrico transition-all duration-500" style={{ width: `${(index / questions.length) * 100}%` }} />
      </div>

      <div key={index} className="animate-scale-in rounded-3xl bg-white p-6 ring-1 ring-slate-200/80 md:p-8">
        <div className="text-lg font-medium leading-relaxed [&_p]:my-0">
          <Markdown text={q.prompt} />
        </div>
        <ul className="mt-6 space-y-2.5">
          {q.options.map((opt, i) => {
            const state = picked === null ? "idle" : i === q.answer ? "right" : i === picked ? "wrong" : "dim";
            return (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => choose(i)}
                  disabled={picked !== null}
                  className={`flex w-full items-start gap-3 rounded-2xl px-4 py-3.5 text-left text-sm ring-1 ring-inset transition ${
                    state === "idle"
                      ? "ring-slate-200 hover:bg-nevoa hover:ring-eletrico/40"
                      : state === "right"
                        ? "bg-emerald-50 text-emerald-900 ring-emerald-300"
                        : state === "wrong"
                          ? "bg-red-50 text-red-900 ring-red-300"
                          : "opacity-50 ring-slate-200"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                      state === "right" ? "bg-emerald-600 text-white" : state === "wrong" ? "bg-red-600 text-white" : "bg-nevoa text-slate-500"
                    }`}
                  >
                    {state === "right" ? <Icon name="check" size={14} /> : LETTERS[i]}
                  </span>
                  <span className="min-w-0 flex-1 pt-1 [&_p]:my-0">
                    <Markdown text={opt} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {picked !== null && (
        <div className="animate-fade-up flex items-center justify-between gap-3">
          <p className={`text-sm font-semibold ${picked === q.answer ? "text-emerald-700" : "text-red-700"}`}>{picked === q.answer ? "Certo!" : "Não é essa."}</p>
          <button type="button" onClick={next} className={buttonStyles.primary}>
            {index + 1 < questions.length ? "Seguinte" : "Ver resultado"} <Icon name="arrowRight" size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
