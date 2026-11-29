import { test } from "node:test";
import assert from "node:assert/strict";
import { linesToList, parseAiChain, parseCatalog, parseLimits } from "./platform-config.ts";

test("cadeia de AI: aceita só entradas válidas", () => {
  assert.deepEqual(parseAiChain({ text: [{ provider: "groq", model: "openai/gpt-oss-120b", enabled: true }] }).text, [
    { provider: "groq", model: "openai/gpt-oss-120b", enabled: true },
  ]);
  assert.equal(parseAiChain({ text: [{ provider: "evil", model: "x1", enabled: true }] }).text, undefined);
  assert.equal(parseAiChain({ text: [{ provider: "groq", model: "a b", enabled: true }] }).text, undefined);
  assert.equal(parseAiChain({ text: [] }).text, undefined);
  assert.equal(parseAiChain(null).vision, undefined);
});

test("limites e catálogo com valores por defeito", () => {
  assert.deepEqual(parseLimits({ mochila_quota_mb: 50, kamba_per_day: 20 }), { mochilaQuotaMb: 50, kambaPerDay: 20 });
  assert.deepEqual(parseLimits({ mochila_quota_mb: 99999, kamba_per_day: -1 }), { mochilaQuotaMb: 100, kambaPerDay: 0 });
  assert.deepEqual(parseCatalog({ institutions: ["UAN", "uan", " ", "ISPTEC"] }), { institutions: ["UAN", "ISPTEC"], subjects: undefined });
  assert.deepEqual(linesToList("Cálculo I\n\n  Física  \ncálculo i\n", 10, 80), ["Cálculo I", "Física"]);
});
