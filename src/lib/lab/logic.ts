/* AULORA Lab — lógica digital: portas, circuitos e tabelas de verdade (sem dependências). */

export type GateType = "AND" | "OR" | "NOT" | "NAND" | "NOR" | "XOR" | "XNOR";
export const GATES: GateType[] = ["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR"];

export const GATE_INFO: Record<GateType, { symbol: string; text: string }> = {
  AND: { symbol: "A·B", text: "1 só quando todas as entradas são 1." },
  OR: { symbol: "A+B", text: "1 quando pelo menos uma entrada é 1." },
  NOT: { symbol: "¬A", text: "Inverte a entrada: 0 passa a 1 e 1 passa a 0." },
  NAND: { symbol: "¬(A·B)", text: "O contrário do AND: 0 só quando todas são 1." },
  NOR: { symbol: "¬(A+B)", text: "O contrário do OR: 1 só quando todas são 0." },
  XOR: { symbol: "A⊕B", text: "1 quando as entradas são diferentes." },
  XNOR: { symbol: "¬(A⊕B)", text: "1 quando as entradas são iguais." },
};

export function evalGate(type: GateType, a: boolean, b = false): boolean {
  switch (type) {
    case "AND": return a && b;
    case "OR": return a || b;
    case "NOT": return !a;
    case "NAND": return !(a && b);
    case "NOR": return !(a || b);
    case "XOR": return a !== b;
    case "XNOR": return a === b;
  }
}

/** Fonte de uma entrada de porta: uma entrada do circuito ("A", "B"…) ou a saída de uma porta anterior ("G1"…). */
export type Source = string;
export type CircuitGate = { id: string; type: GateType; a: Source; b: Source };
export type Circuit = { inputs: string[]; gates: CircuitGate[] };

/**
 * Calcula todas as saídas. Uma porta só pode usar entradas ou portas ANTERIORES (sem ciclos).
 * Devolve null se alguma ligação for inválida.
 */
export function evalCircuit(c: Circuit, values: Record<string, boolean>): Record<string, boolean> | null {
  const known: Record<string, boolean> = {};
  for (const i of c.inputs) known[i] = Boolean(values[i]);
  for (const g of c.gates) {
    if (!(g.a in known) || (g.type !== "NOT" && !(g.b in known))) return null;
    known[g.id] = evalGate(g.type, known[g.a], known[g.b]);
  }
  return known;
}

/** Tabela de verdade: todas as combinações das entradas (até 4 entradas = 16 linhas). */
export function truthTable(c: Circuit): { inputs: boolean[]; outputs: Record<string, boolean> }[] | null {
  const n = Math.min(c.inputs.length, 4);
  const rows: { inputs: boolean[]; outputs: Record<string, boolean> }[] = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const vals = c.inputs.slice(0, n).map((_, i) => Boolean((mask >> (n - 1 - i)) & 1));
    const out = evalCircuit(c, Object.fromEntries(c.inputs.map((name, i) => [name, vals[i]])));
    if (!out) return null;
    rows.push({ inputs: vals, outputs: out });
  }
  return rows;
}

/** Expressão legível da saída de uma porta, ex.: "(A AND B) XOR C". */
export function expression(c: Circuit, id: string, depth = 0): string {
  if (c.inputs.includes(id)) return id;
  const g = c.gates.find((x) => x.id === id);
  if (!g || depth > 20) return "?";
  if (g.type === "NOT") return `NOT ${wrap(expression(c, g.a, depth + 1))}`;
  return `${wrap(expression(c, g.a, depth + 1))} ${g.type} ${wrap(expression(c, g.b, depth + 1))}`;
}
const wrap = (s: string) => (/\s/.test(s) ? `(${s})` : s);

/* ---------- Desafios: construir um circuito com uma tabela de verdade pedida ---------- */

export type LogicChallenge = {
  id: string;
  title: string;
  task: string;
  inputs: string[];
  /** Saída esperada para cada linha da tabela (ordem binária: 00, 01, 10, 11…). */
  target: boolean[];
  /** Portas permitidas (vazio = todas). */
  allowed: GateType[];
};

const b = (s: string) => s.split("").map((c) => c === "1");

export const LOGIC_CHALLENGES: LogicChallenge[] = [
  { id: "nand-not", title: "NOT só com NAND", task: "Constrói um inversor (NOT) usando apenas portas NAND.", inputs: ["A"], target: b("10"), allowed: ["NAND"] },
  { id: "nand-and", title: "AND só com NAND", task: "Constrói uma porta AND usando apenas portas NAND.", inputs: ["A", "B"], target: b("0001"), allowed: ["NAND"] },
  { id: "xor-basicas", title: "XOR com AND, OR e NOT", task: "Constrói um XOR (1 quando A e B são diferentes) só com AND, OR e NOT.", inputs: ["A", "B"], target: b("0110"), allowed: ["AND", "OR", "NOT"] },
  { id: "maioria", title: "Votação por maioria", task: "A saída é 1 quando pelo menos duas das três entradas são 1.", inputs: ["A", "B", "C"], target: b("00010111"), allowed: [] },
];

/** Verifica um desafio: a ÚLTIMA porta é a saída. Devolve o motivo quando falha. */
export function checkChallenge(ch: LogicChallenge, c: Circuit): { ok: boolean; reason?: string } {
  if (!c.gates.length) return { ok: false, reason: "Adiciona pelo menos uma porta." };
  if (ch.allowed.length && c.gates.some((g) => !ch.allowed.includes(g.type))) {
    return { ok: false, reason: `Só podes usar: ${ch.allowed.join(", ")}.` };
  }
  const rows = truthTable({ inputs: ch.inputs, gates: c.gates });
  if (!rows) return { ok: false, reason: "Há ligações inválidas no circuito." };
  const out = c.gates[c.gates.length - 1].id;
  const wrong = rows.findIndex((r, i) => r.outputs[out] !== ch.target[i]);
  if (wrong === -1) return { ok: true };
  const combo = ch.inputs.map((name, k) => `${name}=${rows[wrong].inputs[k] ? 1 : 0}`).join(", ");
  return { ok: false, reason: `Com ${combo} a saída devia ser ${ch.target[wrong] ? 1 : 0}.` };
}
