import { test } from "node:test";
import assert from "node:assert/strict";
import { createThinkFilter } from "./think-filter.ts";

function run(chunks: string[]): string {
  const f = createThinkFilter();
  return chunks.map((c) => f.push(c)).join("") + f.flush();
}

test("texto normal passa intacto", () => {
  assert.equal(run(["Olá, ", "Ana. ", "a < b e x > y"]), "Olá, Ana. a < b e x > y");
});

test("remove o bloco <think> inteiro", () => {
  assert.equal(run(["<think>vou pensar…</think>\n\nResposta final"]), "Resposta final");
});

test("tags partidas entre pedaços", () => {
  assert.equal(run(["<thi", "nk>raciocínio", " longo</th", "ink>  Resposta", " aqui"]), "Resposta aqui");
});

test("texto antes e depois do bloco", () => {
  assert.equal(run(["Início ", "<think>x</think>", "fim"]), "Início fim");
});

test("um '<' no fim de um pedaço não se perde", () => {
  assert.equal(run(["Se a <", " b então"]), "Se a < b então");
});

test("bloco sem fecho não mostra o raciocínio", () => {
  assert.equal(run(["Ok. <think>sem fim"]), "Ok. ");
});

test("caractere a caractere", () => {
  const text = "<think>abc</think>Resultado: 2x";
  assert.equal(run([...text]), "Resultado: 2x");
});
