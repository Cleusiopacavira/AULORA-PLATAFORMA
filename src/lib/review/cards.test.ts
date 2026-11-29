import { test } from "node:test";
import assert from "node:assert/strict";
import { buildQuiz, sanitizeCards, seededRandom } from "./cards.ts";

test("sanitizeCards: aceita vários formatos e limpa", () => {
  assert.deepEqual(sanitizeCards({ cards: [{ front: " O que é $\\pi$? ", back: "Uma constante" }] }), [{ front: "O que é $\\pi$?", back: "Uma constante" }]);
  assert.deepEqual(sanitizeCards([{ question: "Q", answer: "A" }]), [{ front: "Q", back: "A" }]);
  assert.deepEqual(sanitizeCards('Aqui estão:\n```json\n{"cards":[{"front":"F","back":"B"}]}\n```'), [{ front: "F", back: "B" }]);
  assert.deepEqual(sanitizeCards("sem json"), []);
  assert.deepEqual(sanitizeCards(null), []);
});

test("sanitizeCards: ignora vazios, repetidos e tipos errados; respeita o máximo", () => {
  const r = sanitizeCards({
    cards: [
      { front: "A", back: "1" },
      { front: "a", back: "2" }, // repetido (maiúsculas não contam)
      { front: "", back: "x" },
      { front: "B" },
      { front: 5, back: "x" },
      "texto",
      { front: "C", back: "x".repeat(5000) },
    ],
  });
  assert.equal(r.length, 2);
  assert.equal(r[1].back.length, 2000);
  const many = sanitizeCards({ cards: Array.from({ length: 40 }, (_, i) => ({ front: `F${i}`, back: "b" })) });
  assert.equal(many.length, 25);
});

test("buildQuiz: 4 opções, uma certa, sem respostas repetidas", () => {
  const cards = ["2x", "3x²", "cos x", "-sin x", "e^x", "1/x"].map((back, i) => ({ id: `c${i}`, front: `P${i}`, back }));
  const q = buildQuiz(cards, 5, seededRandom(42));
  assert.equal(q.length, 5);
  for (const item of q) {
    assert.equal(item.options.length, 4);
    assert.equal(new Set(item.options).size, 4);
    const card = cards.find((c) => c.id === item.cardId)!;
    assert.equal(item.prompt, card.front);
    assert.equal(item.options[item.answer], card.back);
  }
  assert.equal(new Set(q.map((x) => x.cardId)).size, 5);
});

test("buildQuiz: precisa de 4 respostas diferentes", () => {
  const few = ["a", "b", "B", "c"].map((back, i) => ({ id: `c${i}`, front: `P${i}`, back }));
  assert.deepEqual(buildQuiz(few, 4), []);
});
