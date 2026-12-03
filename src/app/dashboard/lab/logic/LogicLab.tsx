"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import {
  GATES,
  GATE_INFO,
  LOGIC_CHALLENGES,
  checkChallenge,
  evalCircuit,
  evalGate,
  expression,
  truthTable,
  type CircuitGate,
  type GateType,
} from "@/lib/lab/logic";
import { markLabDone } from "../actions";

const ALL_INPUTS = ["A", "B", "C", "D"];
const bit = (v: boolean) => (v ? 1 : 0);

function Bit({ on, onClick, label }: { on: boolean; onClick?: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-pressed={on}
      className={`flex h-11 min-w-11 items-center justify-center gap-1 rounded-xl px-3 font-mono text-sm font-semibold transition ${
        on ? "bg-eletrico text-white" : "bg-slate-100 text-slate-500"
      } ${onClick ? "hover:ring-2 hover:ring-eletrico/30" : ""}`}
    >
      {label} = {bit(on)}
    </button>
  );
}

function Truth({ inputs, columns, rows }: { inputs: string[]; columns: { id: string; label: string }[]; rows: { inputs: boolean[]; outputs: Record<string, boolean> }[] }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-max text-center font-mono text-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            {inputs.map((i) => (
              <th key={i} className="px-3 py-2 font-semibold">{i}</th>
            ))}
            {columns.map((c) => (
              <th key={c.id} className="border-l border-slate-100 px-3 py-2 font-semibold text-noite">{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-slate-100">
              {r.inputs.map((v, k) => (
                <td key={k} className="px-3 py-1.5 text-slate-500">{bit(v)}</td>
              ))}
              {columns.map((c) => (
                <td key={c.id} className={`border-l border-slate-100 px-3 py-1.5 font-semibold ${r.outputs[c.id] ? "text-eletrico" : "text-slate-400"}`}>
                  {bit(r.outputs[c.id])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LogicLab({ done: initialDone, preview }: { done: string[]; preview: boolean }) {
  /* 1. Explorar uma porta */
  const [gate, setGate] = useState<GateType>("AND");
  const [a, setA] = useState(false);
  const [b, setB] = useState(true);

  /* 2. Circuito */
  const [nInputs, setNInputs] = useState(2);
  const [gates, setGates] = useState<CircuitGate[]>([
    { id: "G1", type: "XOR", a: "A", b: "B" },
    { id: "G2", type: "AND", a: "A", b: "B" },
  ]);
  const [values, setValues] = useState<Record<string, boolean>>({ A: true, B: false, C: false, D: false });
  const [challengeId, setChallengeId] = useState<string>("");
  const [result, setResult] = useState<{ ok: boolean; reason?: string } | null>(null);
  const [done, setDone] = useState(() => new Set(initialDone));

  const challenge = LOGIC_CHALLENGES.find((c) => c.id === challengeId) ?? null;
  const inputs = challenge ? challenge.inputs : ALL_INPUTS.slice(0, nInputs);
  const circuit = { inputs, gates };
  const live = evalCircuit(circuit, values);
  const table = truthTable(circuit);

  function sourcesFor(index: number) {
    return [...inputs, ...gates.slice(0, index).map((g) => g.id)];
  }

  function addGate() {
    if (gates.length >= 8) return;
    const used = new Set(gates.map((g) => g.id));
    let n = 1;
    while (used.has(`G${n}`)) n++;
    const srcs = sourcesFor(gates.length);
    setGates([...gates, { id: `G${n}`, type: challenge?.allowed[0] ?? "AND", a: srcs[srcs.length - 1] ?? inputs[0], b: inputs[0] }]);
    setResult(null);
  }

  function update(i: number, patch: Partial<CircuitGate>) {
    setGates(gates.map((g, k) => (k === i ? { ...g, ...patch } : g)));
    setResult(null);
  }

  function remove(i: number) {
    const removed = gates[i].id;
    // Ligações à porta removida passam para a primeira entrada.
    setGates(gates.filter((_, k) => k !== i).map((g) => ({ ...g, a: g.a === removed ? inputs[0] : g.a, b: g.b === removed ? inputs[0] : g.b })));
    setResult(null);
  }

  function pickChallenge(id: string) {
    setChallengeId(id);
    setResult(null);
    // Um desafio começa sem portas (a porta inicial podia já ser a resposta).
    if (id) setGates([]);
  }

  function verify() {
    if (!challenge) return;
    const r = checkChallenge(challenge, circuit);
    setResult(r);
    if (r.ok) {
      setDone((s) => new Set(s).add(challenge.id));
      if (!preview) void markLabDone(`logic:${challenge.id}`);
    }
  }

  const gateRows = [false, true].flatMap((x) => (gate === "NOT" ? [[x, false]] : [false, true].map((y) => [x, y])));

  return (
    <div className="space-y-6">
      <header>
        <Link href="/dashboard/lab" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-eletrico">
          <Icon name="chevronLeft" size={14} /> AULORA Lab
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Logic Lab</h1>
        <p className="mt-1 text-sm text-slate-500">Portas lógicas, circuitos e tabelas de verdade calculadas automaticamente.</p>
      </header>

      {/* Explorar uma porta */}
      <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
        <h2 className="text-base font-semibold">1. Experimenta uma porta</h2>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Porta lógica">
          {GATES.map((g) => (
            <button
              key={g}
              role="radio"
              aria-checked={gate === g}
              onClick={() => setGate(g)}
              className={`h-9 rounded-xl px-3 font-mono text-sm font-semibold ${gate === g ? "bg-noite text-white" : "bg-nevoa text-noite hover:bg-slate-200"}`}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div>
            <p className="text-sm text-slate-600">
              <span className="font-mono font-semibold text-noite">{GATE_INFO[gate].symbol}</span> — {GATE_INFO[gate].text}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Bit on={a} onClick={() => setA(!a)} label="A" />
              {gate !== "NOT" && <Bit on={b} onClick={() => setB(!b)} label="B" />}
              <Icon name="arrowRight" size={18} className="text-slate-300" />
              <span
                className={`flex h-11 items-center rounded-xl px-4 font-mono text-sm font-bold ${evalGate(gate, a, b) ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-600"}`}
                aria-live="polite"
              >
                Saída = {bit(evalGate(gate, a, b))}
              </span>
            </div>
            <p className="mt-3 text-xs text-slate-400">Clica nas entradas para as trocar entre 0 e 1.</p>
          </div>
          <div className="rounded-xl ring-1 ring-slate-100">
            <Truth
              inputs={gate === "NOT" ? ["A"] : ["A", "B"]}
              columns={[{ id: "S", label: gate }]}
              rows={gateRows.map(([x, y]) => ({ inputs: gate === "NOT" ? [x] : [x, y], outputs: { S: evalGate(gate, x, y) } }))}
            />
          </div>
        </div>
      </section>

      {/* Circuito */}
      <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">2. Constrói um circuito</h2>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-slate-500">Desafio</span>
            <select value={challengeId} onChange={(e) => pickChallenge(e.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">
              <option value="">Livre (sem desafio)</option>
              {LOGIC_CHALLENGES.map((c) => (
                <option key={c.id} value={c.id}>
                  {done.has(c.id) ? "✓ " : ""}
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        {challenge ? (
          <p className="mt-3 rounded-xl bg-nevoa px-4 py-3 text-sm text-noite">
            <strong>{challenge.title}:</strong> {challenge.task}
            {challenge.allowed.length > 0 && <span className="block text-xs text-slate-500">Portas permitidas: {challenge.allowed.join(", ")}. A última porta é a saída.</span>}
          </p>
        ) : (
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span className="text-slate-500">Entradas</span>
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                onClick={() => {
                  setNInputs(n);
                  const keep = ALL_INPUTS.slice(0, n);
                  setGates(gates.map((g) => ({ ...g, a: keep.includes(g.a) || g.a.startsWith("G") ? g.a : "A", b: keep.includes(g.b) || g.b.startsWith("G") ? g.b : "A" })));
                }}
                className={`h-8 w-8 rounded-lg text-sm font-semibold ${nInputs === n ? "bg-noite text-white" : "bg-nevoa text-noite"}`}
              >
                {n}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {inputs.map((i) => (
            <Bit key={i} on={!!values[i]} onClick={() => setValues({ ...values, [i]: !values[i] })} label={i} />
          ))}
        </div>

        <ol className="mt-4 space-y-2">
          {gates.map((g, i) => {
            const srcs = sourcesFor(i);
            const out = live?.[g.id];
            return (
              <li key={g.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2.5">
                <span className="w-8 font-mono text-sm font-semibold text-slate-500">{g.id}</span>
                <select aria-label={`Tipo da porta ${g.id}`} value={g.type} onChange={(e) => update(i, { type: e.target.value as GateType })} className="h-9 rounded-lg border border-slate-200 bg-white px-2 font-mono text-sm">
                  {(challenge?.allowed.length ? challenge.allowed : GATES).map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <select aria-label={`Primeira entrada de ${g.id}`} value={g.a} onChange={(e) => update(i, { a: e.target.value })} className="h-9 rounded-lg border border-slate-200 bg-white px-2 font-mono text-sm">
                  {srcs.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                {g.type !== "NOT" && (
                  <select aria-label={`Segunda entrada de ${g.id}`} value={g.b} onChange={(e) => update(i, { b: e.target.value })} className="h-9 rounded-lg border border-slate-200 bg-white px-2 font-mono text-sm">
                    {srcs.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                )}
                <span className={`ml-auto rounded-lg px-2.5 py-1 font-mono text-sm font-bold ${out ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-600"}`}>{out === undefined ? "?" : bit(out)}</span>
                <button onClick={() => remove(i)} aria-label={`Remover ${g.id}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-rose-600">
                  <Icon name="trash" size={15} />
                </button>
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button onClick={addGate} disabled={gates.length >= 8} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-nevoa px-3 text-sm font-semibold text-noite hover:bg-slate-200 disabled:opacity-50">
            <Icon name="plus" size={15} /> Adicionar porta
          </button>
          {challenge && (
            <button onClick={verify} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90">
              <Icon name="check" size={15} /> Verificar
            </button>
          )}
        </div>
        {result && (
          <p role="status" className={`mt-3 rounded-xl px-4 py-3 text-sm ${result.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>
            {result.ok ? "Certo! O teu circuito tem exatamente a tabela de verdade pedida." : result.reason}
          </p>
        )}

        {gates.length > 0 && (
          <p className="mt-4 break-words text-sm text-slate-600">
            <span className="font-medium text-noite">Expressão da saída ({gates[gates.length - 1].id}):</span>{" "}
            <code className="font-mono">{expression(circuit, gates[gates.length - 1].id)}</code>
          </p>
        )}

        <div className="mt-4 rounded-xl ring-1 ring-slate-100">
          {table ? (
            <Truth
              inputs={inputs}
              columns={[
                ...gates.map((g) => ({ id: g.id, label: g.id })),
                ...(challenge ? [{ id: "__target", label: "Pedido" }] : []),
              ]}
              rows={table.map((r, i) => ({ ...r, outputs: { ...r.outputs, ...(challenge ? { __target: challenge.target[i] } : {}) } }))}
            />
          ) : (
            <p className="p-4 text-sm text-rose-600">Há ligações inválidas no circuito.</p>
          )}
        </div>
      </section>
    </div>
  );
}
