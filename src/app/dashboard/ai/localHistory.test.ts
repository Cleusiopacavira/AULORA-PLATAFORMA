import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { deleteLocal, getLocal, readAll, renameLocal, saveLocal, titleFrom } from "./localHistory.ts";

// localStorage simulado (com limite de tamanho opcional para testar "sem espaço").
class MemoryStorage {
  data = new Map<string, string>();
  limit = Infinity;
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (v.length > this.limit) throw new Error("QuotaExceededError");
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}
let store: MemoryStorage;
beforeEach(() => {
  store = new MemoryStorage();
  (globalThis as { localStorage?: unknown }).localStorage = store;
});

const U = "user-1";
const q = (content: string) => ({ role: "user" as const, content });
const a = (content: string) => ({ role: "assistant" as const, content });

test("titleFrom: primeira linha, cortada", () => {
  assert.equal(titleFrom("  Explica derivadas\ncom exemplos"), "Explica derivadas");
  assert.equal(titleFrom("x".repeat(80)).length, 58);
  assert.equal(titleFrom("   "), "Nova conversa");
});

test("guardar, reabrir e continuar uma conversa", () => {
  saveLocal(U, "c1", [q("Plano para quinta?"), a("Aqui vai")]);
  saveLocal(U, "c1", [q("Plano para quinta?"), a("Aqui vai"), q("E sexta?"), a("Também")]);
  const conv = getLocal(U, "c1");
  assert.equal(conv?.title, "Plano para quinta?");
  assert.equal(conv?.turns.length, 4);
  assert.equal(readAll(U).length, 1);
});

test("lista mais recente primeiro, separada por utilizador", async () => {
  saveLocal(U, "c1", [q("Primeira")]);
  await new Promise((r) => setTimeout(r, 5));
  saveLocal(U, "c2", [q("Segunda")]);
  saveLocal("outro", "c3", [q("De outra pessoa")]);
  assert.deepEqual(
    readAll(U).map((c) => c.id),
    ["c2", "c1"]
  );
  assert.equal(readAll("outro").length, 1);
});

test("mudar o nome e apagar (incluindo a última)", () => {
  saveLocal(U, "c1", [q("Pergunta")]);
  assert.equal(renameLocal(U, "c1", "  Cálculo   I "), true);
  assert.equal(getLocal(U, "c1")?.title, "Cálculo I");
  assert.equal(renameLocal(U, "nao-existe", "x"), false);
  assert.equal(deleteLocal(U, "c1"), true);
  assert.deepEqual(readAll(U), []);
});

test("ignora dados corrompidos e conversas vazias", () => {
  store.setItem(`aulora-ai-historico:v1:${U}`, "{lixo");
  assert.deepEqual(readAll(U), []);
  assert.equal(saveLocal(U, "c1", [q("   ")]), null);
});

test("sem espaço: larga as conversas mais antigas", async () => {
  for (let i = 0; i < 5; i++) {
    saveLocal(U, `c${i}`, [q(`Pergunta ${i}`), a("r".repeat(200))]);
    await new Promise((r) => setTimeout(r, 2));
  }
  store.limit = 800; // só cabem ~2-3 conversas
  const saved = saveLocal(U, "nova", [q("A mais recente"), a("ok")]);
  assert.ok(saved);
  const ids = readAll(U).map((c) => c.id);
  assert.equal(ids[0], "nova");
  assert.ok(ids.length < 6);
  assert.ok(!ids.includes("c0"));
});
