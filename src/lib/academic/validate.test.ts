import { test } from "node:test";
import assert from "node:assert/strict";
import { toFiniteNumber, validateAssessmentNumbers } from "./validate.ts";

const v = (weight: unknown, max_score: unknown = 20, score?: unknown) => validateAssessmentNumbers({ weight, max_score, score });

test("peso: recusa -1, 0, 999999999, texto, NaN e Infinity; aceita 1.5 e 100", () => {
  for (const bad of [-1, 0, 999999999, "abc", "", NaN, Infinity, "1e400", null, undefined, {}, [], true]) {
    assert.equal(v(bad).ok, false, `peso ${String(bad)} devia ser recusado`);
  }
  assert.equal(v(1.5).ok, true);
  assert.equal(v("40").ok, true);
  assert.equal(v(100).ok, true);
});

test("nota máxima: recusa 0, negativos, enormes e texto", () => {
  for (const bad of [0, -20, 1001, 999999999, "vinte"]) assert.equal(v(10, bad).ok, false, `max ${bad}`);
  assert.equal(v(10, 20).ok, true);
});

test("nota: entre 0 e a nota máxima; vazia = sem nota", () => {
  for (const bad of [-1, 21, 999999999, "abc", NaN]) assert.equal(v(10, 20, bad).ok, false, `nota ${bad}`);
  const r = v(10, 20, 14.5);
  assert.deepEqual(r, { ok: true, weight: 10, maxScore: 20, score: 14.5 });
  assert.deepEqual(v(10, 20, ""), { ok: true, weight: 10, maxScore: 20, score: null });
  assert.deepEqual(v(10, 20, null), { ok: true, weight: 10, maxScore: 20, score: null });
});

test("toFiniteNumber não aceita truques de tipo", () => {
  assert.equal(toFiniteNumber("12abc"), null);
  assert.equal(toFiniteNumber(" 12 "), 12);
  assert.equal(toFiniteNumber("0x10"), 16); // Number() aceita hexadecimal; depois é limitado pelos intervalos
  assert.equal(toFiniteNumber(true), null);
});
