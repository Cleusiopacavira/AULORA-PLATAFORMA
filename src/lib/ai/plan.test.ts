import { test } from "node:test";
import assert from "node:assert/strict";
import { looksLikePlan, luandaToIso, parsePlanJson, sanitizePlanItems } from "./plan.ts";

const TODAY = "2026-11-28";
const SUBJ = "11111111-2222-3333-4444-555555555555";
const subjects = new Set([SUBJ]);

test("looksLikePlan: deteta planos com dias e horas", () => {
  assert.equal(looksLikePlan("**Segunda**\n- 18:00 – 19:30 Rever derivadas\n- 20:00 Exercícios do capítulo 3 de Cálculo I"), true);
  assert.equal(looksLikePlan("Dia 1 (hoje): das 18h00 às 19h30 estuda limites e depois resolve a ficha de exercícios."), true);
  assert.equal(looksLikePlan("A derivada de x² é 2x. Isto vem da regra da potência, que diz que d/dx xⁿ = n·xⁿ⁻¹ sempre."), false);
});

test("parsePlanJson: aceita objeto, lista, bloco de código e lixo", () => {
  assert.equal(parsePlanJson('{"items":[{"a":1}]}').length, 1);
  assert.equal(parsePlanJson('[{"a":1},{"b":2}]').length, 2);
  assert.equal(parsePlanJson('Aqui está:\n```json\n{"items":[{"a":1}]}\n```').length, 1);
  assert.deepEqual(parsePlanJson("sem json"), []);
  assert.deepEqual(parsePlanJson("{partido"), []);
});

test("sanitizePlanItems: normaliza, filtra e ordena", () => {
  const items = sanitizePlanItems(
    [
      { title: "  Rever   derivadas ", date: "2026-11-29", start: "9:00", end: "10h30", subject_id: SUBJ },
      { title: "Hoje cedo", date: TODAY, start: "08:00", end: "07:00" }, // fim inválido → +1h
      { title: "Passado", date: "2026-11-27", start: "10:00", end: "11:00" },
      { title: "Hora má", date: "2026-11-30", start: "25:00" },
      { title: "", date: "2026-11-30", start: "10:00" },
      { title: "Disciplina alheia", date: "2026-11-30", start: "10:00", subject_id: "99999999-2222-3333-4444-555555555555" },
      { title: "rever derivadas", date: "2026-11-29", start: "09:00" }, // duplicado
      { title: "Muito longe", date: "2027-12-01", start: "10:00" },
      { title: "Tarde demais", date: "2026-11-30", start: "23:30" }, // sem fim possível
      "lixo",
    ],
    TODAY,
    subjects
  );
  assert.deepEqual(
    items.map((i) => [i.title, i.date, i.start, i.end, i.subject_id]),
    [
      ["Hoje cedo", TODAY, "08:00", "09:00", null],
      ["Rever derivadas", "2026-11-29", "09:00", "10:30", SUBJ],
      ["Disciplina alheia", "2026-11-30", "10:00", "11:00", null],
    ]
  );
  assert.deepEqual(sanitizePlanItems("não é lista", TODAY, subjects), []);
});

test("luandaToIso: Luanda é UTC+1", () => {
  assert.equal(luandaToIso("2026-11-29", "18:00"), "2026-11-29T17:00:00.000Z");
  assert.equal(luandaToIso("2026-11-29", "00:30"), "2026-11-28T23:30:00.000Z");
});
