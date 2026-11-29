import { test } from "node:test";
import assert from "node:assert/strict";
import { intervalLabel, nextInterval, schedule, studyStreak, type CardState } from "./srs.ts";

const NEW: CardState = { ease: 2.5, interval_days: 0, reps: 0, lapses: 0 };
// 29/11/2026 15:00 em Luanda
const NOW = new Date("2026-11-29T14:00:00Z");

test("cartão novo: Bem → amanhã à meia-noite de Luanda; Fácil → 3 dias", () => {
  const good = schedule(NEW, 3, NOW);
  assert.equal(good.interval_days, 1);
  assert.equal(good.reps, 1);
  assert.equal(good.due_at, "2026-11-29T23:00:00.000Z"); // 30/11 00:00 em Luanda
  assert.equal(schedule(NEW, 4, NOW).interval_days, 3);
  assert.equal(schedule(NEW, 4, NOW).ease, 2.65);
});

test("errar: volta em 10 minutos, reinicia e baixa a facilidade", () => {
  const s = schedule({ ease: 2.5, interval_days: 20, reps: 5, lapses: 1 }, 1, NOW);
  assert.equal(s.reps, 0);
  assert.equal(s.interval_days, 0);
  assert.equal(s.lapses, 2);
  assert.equal(s.ease, 2.3);
  assert.equal(s.due_at, new Date(NOW.getTime() + 600_000).toISOString());
});

test("intervalos crescem e respeitam limites", () => {
  let c: CardState = NEW;
  const seen: number[] = [];
  for (let i = 0; i < 8; i++) {
    const s = schedule(c, 3, NOW);
    seen.push(s.interval_days);
    c = s;
  }
  assert.deepEqual(seen.slice(0, 4), [1, 3, 8, 20]);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1]);
  assert.ok(seen.every((d) => d <= 365));
  // Difícil cresce devagar; Fácil mais depressa
  const mid: CardState = { ease: 2.5, interval_days: 10, reps: 4, lapses: 0 };
  assert.equal(nextInterval(mid, 2), 12);
  assert.equal(nextInterval(mid, 3), 25);
  assert.equal(nextInterval(mid, 4), 33);
  // a facilidade nunca sai de 1.3–3.0
  assert.equal(schedule({ ...mid, ease: 1.3 }, 1, NOW).ease, 1.3);
  assert.equal(schedule({ ...mid, ease: 3 }, 4, NOW).ease, 3);
  assert.equal(schedule({ ...mid, interval_days: 300 }, 4, NOW).interval_days, 365);
});

test("teste marcado: o cartão volta antes do teste", () => {
  const mid: CardState = { ease: 2.5, interval_days: 10, reps: 4, lapses: 0 };
  // teste a 05/12 → no máximo 5 dias (volta a 04/12, véspera)
  const s = schedule(mid, 3, NOW, "2026-12-05");
  assert.equal(s.interval_days, 5);
  assert.equal(s.due_at, "2026-12-03T23:00:00.000Z");
  // teste amanhã → volta amanhã (dia do teste)
  assert.equal(schedule(mid, 4, NOW, "2026-11-30").interval_days, 1);
  // teste hoje ou no passado → ignora
  assert.equal(schedule(mid, 3, NOW, "2026-11-29").interval_days, 25);
  assert.equal(schedule(mid, 3, NOW, null).interval_days, 25);
});

test("rótulos e sequência de dias", () => {
  assert.equal(intervalLabel(0), "10 min");
  assert.equal(intervalLabel(1), "1 dia");
  assert.equal(intervalLabel(12), "12 dias");
  assert.equal(intervalLabel(40), "1 mês");
  assert.equal(intervalLabel(120), "4 meses");
  assert.equal(studyStreak(["2026-11-29", "2026-11-28", "2026-11-27", "2026-11-25"], NOW), 3);
  assert.equal(studyStreak(["2026-11-28", "2026-11-27"], NOW), 2); // ainda não reviu hoje
  assert.equal(studyStreak(["2026-11-26"], NOW), 0);
  // 23:30 de Luanda ainda é o mesmo dia
  assert.equal(studyStreak(["2026-11-29"], new Date("2026-11-29T22:30:00Z")), 1);
});
