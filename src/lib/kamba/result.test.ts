import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeKamba } from "./result.ts";

const TODAY = "2026-11-29";

test("resposta completa é aceite e limpa", () => {
  const r = sanitizeKamba(
    '```json\n{"legible":true,"title":"Regra da cadeia","subject_guess":"Cálculo II","explanation":"A regra...","summary":["um","", "dois"],' +
      '"exercises":[{"question":"Deriva $\\\\sin(x^2)$","solution":"$2x\\\\cos(x^2)$"},{"question":"sem solução"}],' +
      '"cards":[{"front":"Regra da cadeia?","back":"f\'(g(x))g\'(x)"},{"front":"regra da cadeia?","back":"repetido"}],' +
      '"dates":[{"kind":"test","title":"Teste de Cálculo","date":"2026-12-12","time":"10:00"},{"kind":"task","title":"Passado","date":"2026-11-01"},' +
      '{"kind":"party","title":"x","date":"2026-12-20"},{"kind":"task","title":"Data falsa","date":"2026-02-30"},{"kind":"event","title":"Longe","date":"2028-01-01"},' +
      '{"kind":"task","title":"Relatório","date":"2026-12-04","time":"25:00"}]}\n```',
    TODAY
  );
  assert.ok(r);
  assert.equal(r.title, "Regra da cadeia");
  assert.deepEqual(r.summary, ["um", "dois"]);
  assert.equal(r.exercises.length, 1);
  assert.equal(r.cards.length, 1);
  assert.deepEqual(r.dates, [
    { kind: "test", title: "Teste de Cálculo", date: "2026-12-12", time: "10:00" },
    { kind: "task", title: "Relatório", date: "2026-12-04", time: null },
  ]);
  assert.equal(r.legible, true);
});

test("imagem ilegível ou resposta inválida", () => {
  assert.equal(sanitizeKamba({ legible: false, explanation: "" }, TODAY)?.legible, false);
  assert.equal(sanitizeKamba({ explanation: "" }, TODAY)?.legible, false);
  assert.equal(sanitizeKamba("nada de json", TODAY), null);
  assert.equal(sanitizeKamba([1, 2], TODAY), null);
  const r = sanitizeKamba({ explanation: "x", cards: Array.from({ length: 30 }, (_, i) => ({ front: `F${i}`, back: "b" })) }, TODAY);
  assert.equal(r?.cards.length, 12);
  assert.equal(r?.title, "Explicação");
});

test("LaTeX sem barras duplicadas não estraga o JSON nem as fórmulas", () => {
  // Barras inválidas no JSON (\cdot, \int) e escapes que viram caracteres de controlo (\frac, \theta).
  const raw = String.raw`{"title":"Integrais","explanation":"$\int x \cdot e^x dx$ e $\frac{1}{2}$, $\theta$, $\beta$, $\nabla f$, $a \neq b$\nNova linha","summary":["$\sqrt{2}$"]}`;
  const r = sanitizeKamba(raw, "2026-11-29");
  assert.ok(r);
  assert.equal(r.explanation, String.raw`$\int x \cdot e^x dx$ e $\frac{1}{2}$, $\theta$, $\beta$, $\nabla f$, $a \neq b$` + "\nNova linha");
  assert.deepEqual(r.summary, [String.raw`$\sqrt{2}$`]);
});
