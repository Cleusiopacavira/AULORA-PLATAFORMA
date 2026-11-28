import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, dayKey, dueLabel, startOfWeek, isValidDayKey } from "./format.ts";
import { normalize, overallAverage, subjectAverage } from "./grades.ts";
import type { Assessment } from "./constants.ts";

const a = (weight: number, score?: number, max = 20): Assessment => ({
  id: crypto.randomUUID(),
  subject_id: "s",
  title: "t",
  assessment_type: "test",
  assessment_date: null,
  weight,
  grade: score === undefined ? null : { id: "g", score, max_score: max, feedback: null },
});

test("média ponderada ignora avaliações sem nota", () => {
  assert.equal(subjectAverage([a(1, 10), a(3, 18)]), 16); // (10*1 + 18*3) / 4
  assert.equal(subjectAverage([a(1, 12), a(5)]), 12);
  assert.equal(subjectAverage([a(1)]), null);
});

test("normaliza notas de escalas diferentes", () => {
  assert.equal(normalize(50, 100), 10);
  assert.equal(subjectAverage([a(1, 50, 100), a(1, 20, 20)]), 15);
});

test("média geral só conta disciplinas com notas", () => {
  assert.equal(overallAverage([10, null, 16]), 13);
  assert.equal(overallAverage([null]), null);
});

test("semanas começam à segunda-feira", () => {
  assert.equal(startOfWeek("2026-11-28"), "2026-11-23"); // sábado → segunda
  assert.equal(startOfWeek("2026-11-29"), "2026-11-23"); // domingo → segunda anterior
  assert.equal(startOfWeek("2026-11-23"), "2026-11-23");
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
});

test("dayKey usa o fuso de Luanda (UTC+1)", () => {
  assert.equal(dayKey("2026-11-28T23:30:00Z"), "2026-11-29");
  assert.equal(dayKey("2026-11-28T22:59:00Z"), "2026-11-28");
  assert.equal(isValidDayKey("2026-02-30x"), false);
});

test("rótulos de prazo", () => {
  assert.equal(dueLabel("2026-11-27T10:00:00Z", "2026-11-28").tone, "overdue");
  assert.equal(dueLabel("2026-11-28T13:00:00Z", "2026-11-28").text, "Hoje, 14:00");
  assert.equal(dueLabel("2026-11-29T22:59:00Z", "2026-11-28").text, "Amanhã"); // 23:59 = sem hora
});

test("requiredGrade: nota necessária para chegar à positiva", async () => {
  const { requiredGrade, subjectAverage: avg } = await import("./grades.ts");
  const t1 = a(30, 9); // 9/20, peso 30
  const x = requiredGrade([t1], 40, 10)!;
  assert.equal(x, 10.75);
  // Confirmação: com 10,75 no teste de peso 40, a média fica exatamente 10.
  assert.equal(avg([t1, a(40, x)]), 10);
  assert.equal(requiredGrade([], 40, 10), 10); // sem notas: basta 10
  assert.ok(requiredGrade([a(50, 20)], 50, 10)! <= 0); // já garantido
  assert.ok(requiredGrade([a(70, 2)], 30, 10)! > 20); // impossível só com esta avaliação
});
