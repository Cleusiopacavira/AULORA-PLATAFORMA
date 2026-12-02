import { test } from "node:test";
import assert from "node:assert/strict";
import { evalCircuit, evalGate, expression, truthTable, type Circuit } from "./logic.ts";
import { parseArray, runAlgorithm } from "./algorithms.ts";

test("portas lógicas", () => {
  const t = (type: Parameters<typeof evalGate>[0]) => [evalGate(type, false, false), evalGate(type, false, true), evalGate(type, true, false), evalGate(type, true, true)];
  assert.deepEqual(t("AND"), [false, false, false, true]);
  assert.deepEqual(t("OR"), [false, true, true, true]);
  assert.deepEqual(t("NAND"), [true, true, true, false]);
  assert.deepEqual(t("NOR"), [true, false, false, false]);
  assert.deepEqual(t("XOR"), [false, true, true, false]);
  assert.deepEqual(t("XNOR"), [true, false, false, true]);
  assert.equal(evalGate("NOT", true), false);
});

test("circuito: meio-somador (XOR = soma, AND = transporte)", () => {
  const c: Circuit = { inputs: ["A", "B"], gates: [{ id: "G1", type: "XOR", a: "A", b: "B" }, { id: "G2", type: "AND", a: "A", b: "B" }] };
  const rows = truthTable(c)!;
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map((r) => [r.outputs.G1, r.outputs.G2]), [[false, false], [true, false], [true, false], [false, true]]);
  assert.equal(expression({ ...c, gates: [...c.gates, { id: "G3", type: "NOT", a: "G2", b: "A" }] }, "G3"), "NOT (A AND B)");
  // ligação a uma porta que ainda não existe → inválido
  assert.equal(evalCircuit({ inputs: ["A"], gates: [{ id: "G1", type: "AND", a: "A", b: "G2" }] }, { A: true }), null);
});

test("algoritmos: ordenações ordenam e contam operações", () => {
  const input = [5, 3, 8, 1, 9, 2];
  for (const id of ["bubble", "selection", "insertion"] as const) {
    const steps = runAlgorithm(id, input);
    const last = steps[steps.length - 1];
    assert.deepEqual(last.array, [1, 2, 3, 5, 8, 9], id);
    assert.ok(last.comparisons > 0 && last.swaps > 0, id);
  }
  // bubble numa lista já ordenada: 1 passagem (n-1 comparações), 0 trocas
  const best = runAlgorithm("bubble", [1, 2, 3, 4]).at(-1)!;
  assert.equal(best.comparisons, 3);
  assert.equal(best.swaps, 0);
});

test("algoritmos: pesquisas", () => {
  const lin = runAlgorithm("linear", [4, 7, 1, 9], 1).at(-1)!;
  assert.equal(lin.found, 2);
  assert.equal(lin.comparisons, 3);
  const bin = runAlgorithm("binary", [9, 1, 7, 4, 12, 3, 20], 12).at(-1)!;
  assert.equal(bin.array[bin.found!], 12);
  assert.ok(bin.comparisons <= 3);
  assert.equal(runAlgorithm("binary", [1, 2, 3], 7).at(-1)!.found, undefined);
  assert.deepEqual(parseArray("5, 3 8;1"), [5, 3, 8, 1]);
  assert.equal(parseArray("a, 2"), null);
  assert.equal(parseArray(Array(25).fill("1").join(",")), null);
});

import { buildSrcdoc, loopProtect } from "./sandbox.ts";
import { EXERCISES } from "./exercises.ts";

test("sandbox: proteção de ciclos", () => {
  assert.equal(loopProtect("while (true) { x++; }"), "while (true) {__lp(); x++; }");
  assert.equal(loopProtect("for (let i = 0; i < f(2); i++) {a()}"), "for (let i = 0; i < f(2); i++) {__lp();a()}");
  assert.equal(loopProtect("do { y() } while (z)"), "do {__lp(); y() } while (z)");
  // strings, comentários e nomes parecidos não mexem
  assert.equal(loopProtect('const s = "while (x) {";'), 'const s = "while (x) {";');
  assert.equal(loopProtect("// for (;;) {\nforEach(1)"), "// for (;;) {\nforEach(1)");
  assert.equal(loopProtect("a.for(1); doTask({})"), "a.for(1); doTask({})");
  // ciclo infinito real é interrompido
  const lp = (() => { const t0 = Date.now(); return () => { if (Date.now() - t0 > 50) throw new Error("limite"); }; })();
  assert.throws(() => new Function("__lp", loopProtect("while (true) { }"))(lp), /limite/);
});

test("sandbox: documento gerado", () => {
  const doc = buildSrcdoc({ run: "r1", html: "<p>x</p>", css: "</style><b>", js: "console.log('</script><script>alert(1)')", tests: [{ label: "t", expr: "1+1", expected: 2 }] });
  assert.ok(!doc.includes("</script><script>alert"), "o código não fecha o script");
  assert.ok(!doc.includes("</style><b>"), "o CSS não fecha o style");
  assert.ok(!doc.includes("__OFF__") && !doc.includes("__aulora_user_js__"));
  // todos os <script> têm sintaxe válida
  for (const m of doc.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1]));
  // os testes de todos os exercícios compilam
  for (const ex of EXERCISES) {
    const d = buildSrcdoc({ run: "r", html: "", css: "", js: "", tests: ex.tests });
    for (const m of d.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1]), ex.id);
  }
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, EXERCISES.length);
});

import { LOGIC_CHALLENGES, checkChallenge } from "./logic.ts";

test("lógica: desafios", () => {
  const get = (id: string) => LOGIC_CHALLENGES.find((c) => c.id === id)!;
  assert.equal(checkChallenge(get("nand-not"), { inputs: ["A"], gates: [{ id: "G1", type: "NAND", a: "A", b: "A" }] }).ok, true);
  assert.equal(checkChallenge(get("nand-not"), { inputs: ["A"], gates: [{ id: "G1", type: "NOT", a: "A", b: "A" }] }).ok, false);
  const xor = { inputs: ["A", "B"], gates: [
    { id: "G1", type: "OR" as const, a: "A", b: "B" },
    { id: "G2", type: "AND" as const, a: "A", b: "B" },
    { id: "G3", type: "NOT" as const, a: "G2", b: "G2" },
    { id: "G4", type: "AND" as const, a: "G1", b: "G3" },
  ] };
  assert.equal(checkChallenge(get("xor-basicas"), xor).ok, true);
  const maj = { inputs: ["A", "B", "C"], gates: [
    { id: "G1", type: "AND" as const, a: "A", b: "B" },
    { id: "G2", type: "AND" as const, a: "B", b: "C" },
    { id: "G3", type: "AND" as const, a: "A", b: "C" },
    { id: "G4", type: "OR" as const, a: "G1", b: "G2" },
    { id: "G5", type: "OR" as const, a: "G4", b: "G3" },
  ] };
  assert.equal(checkChallenge(get("maioria"), maj).ok, true);
  assert.match(checkChallenge(get("maioria"), { ...maj, gates: maj.gates.slice(0, 4) }).reason!, /devia ser 1/);
  for (const c of LOGIC_CHALLENGES) assert.equal(c.target.length, 1 << c.inputs.length, c.id);
});
