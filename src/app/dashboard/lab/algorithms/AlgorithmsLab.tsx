"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { ALGORITHMS, parseArray, randomArray, runAlgorithm, type AlgorithmId } from "@/lib/lab/algorithms";
import { markLabDone } from "../actions";

const SPEEDS = [
  { label: "Lento", ms: 1100 },
  { label: "Normal", ms: 600 },
  { label: "Rápido", ms: 250 },
];

export function AlgorithmsLab({ done: initialDone, preview }: { done: string[]; preview: boolean }) {
  const [algo, setAlgo] = useState<AlgorithmId>("bubble");
  const [text, setText] = useState("38, 12, 91, 5, 47, 23, 66, 14");
  const [target, setTarget] = useState("47");
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [done, setDone] = useState(() => new Set(initialDone));

  const info = ALGORITHMS[algo];
  const parsed = parseArray(text);
  const targetNum = Number(target);
  const validTarget = info.kind === "sort" || (target.trim() !== "" && Number.isInteger(targetNum));
  const steps = useMemo(
    () => (parsed && validTarget ? runAlgorithm(algo, parsed, info.kind === "search" ? targetNum : undefined) : []),
    // parsed é derivado de text
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [algo, text, target]
  );
  const last = Math.max(0, steps.length - 1);
  const current = steps[Math.min(step, last)];
  const max = current ? Math.max(...current.array.map((v) => Math.abs(v)), 1) : 1;

  /* Reprodução automática. */
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setStep((s) => {
        if (s >= last) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, SPEEDS[speed].ms);
    return () => clearInterval(t);
  }, [playing, speed, last]);

  /* Ver o algoritmo até ao fim conta como concluído. */
  const reachedEnd = steps.length > 1 && step >= last;
  if (reachedEnd && !done.has(algo)) setDone(new Set(done).add(algo));
  const sent = useRef(new Set(initialDone));
  useEffect(() => {
    if (!reachedEnd || preview || sent.current.has(algo)) return;
    sent.current.add(algo);
    void markLabDone(`algo:${algo}`);
  }, [reachedEnd, algo, preview]);

  function restart(nextAlgo = algo) {
    setAlgo(nextAlgo);
    setStep(0);
    setPlaying(false);
  }

  return (
    <div className="space-y-6">
      <header>
        <Link href="/dashboard/lab" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-eletrico">
          <Icon name="chevronLeft" size={14} /> AULORA Lab
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Algorithms Lab</h1>
        <p className="mt-1 text-sm text-slate-500">Vê cada algoritmo a trabalhar, passo a passo, com as comparações e trocas contadas.</p>
      </header>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Algoritmo">
          {(Object.keys(ALGORITHMS) as AlgorithmId[]).map((id) => (
            <button
              key={id}
              role="radio"
              aria-checked={algo === id}
              onClick={() => restart(id)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold ${algo === id ? "bg-noite text-white" : "bg-nevoa text-noite hover:bg-slate-200"}`}
            >
              {done.has(id) && <Icon name="check" size={13} />}
              {ALGORITHMS[id].name}
            </button>
          ))}
        </div>

        <p className="mt-4 text-sm leading-6 text-slate-600">{info.text}</p>
        <p className="mt-1 text-xs text-slate-500">
          Melhor caso <span className="font-mono font-semibold text-noite">{info.best}</span> · Pior caso{" "}
          <span className="font-mono font-semibold text-noite">{info.worst}</span>
          {info.needsSorted && " · Exige a lista ordenada (é ordenada antes de começar)."}
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1 text-xs font-medium text-slate-500">
            Lista (até 20 números)
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setStep(0);
                setPlaying(false);
              }}
              className={`mt-1 h-10 w-full rounded-xl border bg-white px-3 font-mono text-sm text-noite ${parsed ? "border-slate-200" : "border-rose-300"}`}
            />
          </label>
          {info.kind === "search" && (
            <label className="w-28 text-xs font-medium text-slate-500">
              Procurar
              <input
                value={target}
                inputMode="numeric"
                onChange={(e) => {
                  setTarget(e.target.value);
                  setStep(0);
                  setPlaying(false);
                }}
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-noite"
              />
            </label>
          )}
          <button
            onClick={() => {
              setText(randomArray(10).join(", "));
              setStep(0);
              setPlaying(false);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-nevoa px-3 text-sm font-semibold text-noite hover:bg-slate-200"
          >
            <Icon name="refresh" size={14} /> Aleatória
          </button>
        </div>
        {!parsed && <p className="mt-2 text-sm text-rose-600">Escreve entre 1 e 20 números inteiros separados por vírgulas.</p>}

        {current && (
          <>
            <div className="mt-6 flex h-56 items-end gap-1 rounded-xl bg-slate-50 p-3 sm:gap-1.5" aria-hidden>
              {current.array.map((v, i) => {
                const active = current.active.includes(i);
                const found = current.found === i;
                const finished = current.done.includes(i);
                const outside = current.range && (i < current.range[0] || i > current.range[1]);
                return (
                  <div key={i} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                    <span className="font-mono text-[10px] text-slate-500 sm:text-xs">{v}</span>
                    <div
                      className={`w-full rounded-t-md transition-all duration-200 ${
                        found ? "bg-emerald-500" : active ? "bg-amber-400" : outside && info.kind === "search" ? "bg-slate-200" : finished ? "bg-eletrico" : "bg-noite/70"
                      }`}
                      style={{ height: `${Math.max(4, (Math.abs(v) / max) * 160)}px` }}
                    />
                  </div>
                );
              })}
            </div>
            <p className="mt-3 min-h-[1.5rem] text-sm font-medium text-noite" aria-live="polite">
              {current.note}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button onClick={() => restart()} aria-label="Recomeçar" className="flex h-10 w-10 items-center justify-center rounded-xl bg-nevoa text-noite hover:bg-slate-200">
                <Icon name="refresh" size={16} />
              </button>
              <button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} aria-label="Passo anterior" className="flex h-10 w-10 items-center justify-center rounded-xl bg-nevoa text-noite hover:bg-slate-200 disabled:opacity-40">
                <Icon name="chevronLeft" size={16} />
              </button>
              <button
                onClick={() => {
                  if (step >= last) setStep(0);
                  setPlaying((p) => !p);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90"
              >
                {playing ? "Pausa" : (<><Icon name="play" size={14} /> Reproduzir</>)}
              </button>
              <button onClick={() => setStep((s) => Math.min(last, s + 1))} disabled={step >= last} aria-label="Passo seguinte" className="flex h-10 w-10 items-center justify-center rounded-xl bg-nevoa text-noite hover:bg-slate-200 disabled:opacity-40">
                <Icon name="chevronRight" size={16} />
              </button>
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Velocidade" className="h-10 rounded-xl border border-slate-200 bg-white px-2 text-sm">
                {SPEEDS.map((s, i) => (
                  <option key={s.label} value={i}>
                    {s.label}
                  </option>
                ))}
              </select>
              <span className="ml-auto text-sm text-slate-500">
                Passo {Math.min(step, last) + 1}/{steps.length}
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Comparações</dt>
                <dd className="text-xl font-semibold">{current.comparisons}</dd>
              </div>
              {info.kind === "sort" && (
                <div className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Trocas</dt>
                  <dd className="text-xl font-semibold">{current.swaps}</dd>
                </div>
              )}
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Elementos (n)</dt>
                <dd className="text-xl font-semibold">{current.array.length}</dd>
              </div>
            </dl>
            <p className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
              <Legend className="bg-amber-400" label="Em análise" />
              <Legend className="bg-eletrico" label={info.kind === "sort" ? "Na posição final" : "Verificado"} />
              {info.kind === "search" && <Legend className="bg-emerald-500" label="Encontrado" />}
              {info.kind === "search" && <Legend className="bg-slate-200" label="Descartado" />}
            </p>
          </>
        )}
      </section>

      <DataStructures />
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-sm ${className}`} /> {label}
    </span>
  );
}

/* ---------- Pilha, fila e lista ligada ---------- */

type Kind = "stack" | "queue" | "list";
const KIND_INFO: Record<Kind, { name: string; text: string }> = {
  stack: { name: "Pilha (LIFO)", text: "O último a entrar é o primeiro a sair. push e pop acontecem no topo — O(1)." },
  queue: { name: "Fila (FIFO)", text: "O primeiro a entrar é o primeiro a sair. Entra no fim, sai do início — O(1)." },
  list: { name: "Lista ligada", text: "Cada nó aponta para o seguinte. Inserir no início é O(1); procurar ou inserir no fim é O(n)." },
};

function DataStructures() {
  const [kind, setKind] = useState<Kind>("stack");
  const [items, setItems] = useState<number[]>([7, 3, 9]);
  const [value, setValue] = useState("5");
  const [log, setLog] = useState<string[]>([]);
  const [highlight, setHighlight] = useState<number | null>(null);

  const num = Number(value);
  const ok = value.trim() !== "" && Number.isInteger(num) && Math.abs(num) <= 999;
  const note = (s: string) => setLog((l) => [s, ...l].slice(0, 6));

  function act(op: string) {
    setHighlight(null);
    if (op === "push" || op === "enqueue" || op === "append") {
      if (!ok || items.length >= 10) return note(items.length >= 10 ? "Cheia: máximo de 10 elementos neste exemplo." : "Escreve um número inteiro.");
      setItems([...items, num]);
      note(op === "append" ? `append(${num}): percorre ${items.length} nó(s) até ao fim — O(n).` : `${op}(${num}) — O(1).`);
    } else if (op === "prepend") {
      if (!ok || items.length >= 10) return note("Escreve um número inteiro (máx. 10 elementos).");
      setItems([num, ...items]);
      note(`prepend(${num}): o novo nó passa a ser a cabeça — O(1).`);
    } else if (op === "pop") {
      if (!items.length) return note("pop(): a pilha está vazia (underflow).");
      note(`pop() → ${items[items.length - 1]} — O(1).`);
      setItems(items.slice(0, -1));
    } else if (op === "dequeue") {
      if (!items.length) return note("dequeue(): a fila está vazia.");
      note(`dequeue() → ${items[0]} — O(1).`);
      setItems(items.slice(1));
    } else if (op === "find") {
      const i = items.indexOf(num);
      setHighlight(i >= 0 ? i : null);
      note(i >= 0 ? `find(${num}): encontrado após ${i + 1} visita(s) — O(n).` : `find(${num}): não existe; visitou ${items.length} nó(s).`);
    } else if (op === "remove") {
      const i = items.indexOf(num);
      if (i < 0) return note(`remove(${num}): não existe.`);
      setItems(items.filter((_, k) => k !== i));
      note(`remove(${num}): o nó anterior passa a apontar para o seguinte.`);
    }
  }

  const ops: Record<Kind, [string, string][]> = {
    stack: [["push", "push"], ["pop", "pop"]],
    queue: [["enqueue", "enqueue"], ["dequeue", "dequeue"]],
    list: [["prepend", "Inserir no início"], ["append", "Inserir no fim"], ["find", "Procurar"], ["remove", "Remover"]],
  };

  return (
    <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
      <h2 className="text-base font-semibold">Estruturas de dados</h2>
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Estrutura">
        {(Object.keys(KIND_INFO) as Kind[]).map((k) => (
          <button
            key={k}
            role="radio"
            aria-checked={kind === k}
            onClick={() => {
              setKind(k);
              setLog([]);
              setHighlight(null);
            }}
            className={`h-9 rounded-xl px-3 text-sm font-semibold ${kind === k ? "bg-noite text-white" : "bg-nevoa text-noite hover:bg-slate-200"}`}
          >
            {KIND_INFO[k].name}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-slate-600">{KIND_INFO[kind].text}</p>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="w-24 text-xs font-medium text-slate-500">
          Valor
          <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="numeric" className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-noite" />
        </label>
        {ops[kind].map(([op, label]) => (
          <button key={op} onClick={() => act(op)} className="h-10 rounded-xl bg-nevoa px-3 font-mono text-sm font-semibold text-noite hover:bg-slate-200">
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5 relative overflow-x-auto rounded-xl bg-slate-50 p-4">
        {items.length === 0 ? (
          <p className="text-sm text-slate-400">Vazia.</p>
        ) : kind === "stack" ? (
          <div className="flex flex-col-reverse items-start gap-1.5">
            {items.map((v, i) => (
              <div key={i} className={`flex h-9 w-28 items-center justify-between rounded-lg px-3 font-mono text-sm font-semibold ${i === items.length - 1 ? "bg-eletrico text-white" : "bg-white ring-1 ring-slate-200"}`}>
                {v}
                {i === items.length - 1 && <span className="text-[10px] font-normal opacity-80">topo</span>}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex min-w-max items-center gap-2">
            {kind === "list" && <span className="font-mono text-xs text-slate-400">cabeça →</span>}
            {items.map((v, i) => (
              <div key={i} className="flex items-center gap-2">
                <div
                  className={`flex h-10 min-w-12 flex-col items-center justify-center rounded-lg px-3 font-mono text-sm font-semibold ${
                    highlight === i ? "bg-emerald-500 text-white" : kind === "queue" && i === 0 ? "bg-eletrico text-white" : "bg-white ring-1 ring-slate-200"
                  }`}
                >
                  {v}
                </div>
                {i < items.length - 1 && <Icon name="arrowRight" size={14} className="text-slate-400" />}
              </div>
            ))}
            {kind === "list" && <span className="font-mono text-xs text-slate-400">→ null</span>}
            {kind === "queue" && <span className="ml-2 text-xs text-slate-400">(sai pela esquerda, entra pela direita)</span>}
          </div>
        )}
      </div>

      {log.length > 0 && (
        <ul className="mt-3 space-y-1 font-mono text-xs text-slate-600" aria-live="polite">
          {log.map((l, i) => (
            <li key={i} className={i === 0 ? "font-semibold text-noite" : ""}>
              {l}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
