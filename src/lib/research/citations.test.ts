import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { formatReference, inTextCitation, missingFields, parseAuthors, sortForStyle, type Source } from "./citations.ts";
import { buildDocx, crc32, fileSlug } from "./docx.ts";
import { buildDocument } from "./document.ts";
import { parseBlocks, sectionRole, wordCount } from "./structure.ts";

const book: Source = {
  type: "livro",
  title: "Introdução à programação: conceitos e prática",
  authors: [{ family: "Silva", given: "João Manuel" }, { family: "Costa", given: "Ana" }],
  year: 2021,
  publisher: "Mayamba",
  city: "Luanda",
  edition: "2",
};
const article: Source = {
  type: "artigo",
  title: "Algoritmos de ordenação no ensino",
  authors: [{ family: "Neto", given: "Paulo" }],
  year: 2019,
  journal: "Revista Angolana de Ciência",
  volume: "4",
  issue: "2",
  pages: "10-25",
  doi: "10.1234/rac.2019.42",
};

test("ABNT NBR 6023: livro, artigo, tese e website", () => {
  const b = formatReference(book, "abnt");
  assert.equal(b.text, "SILVA, João Manuel; COSTA, Ana. Introdução à programação: conceitos e prática. 2. ed. Luanda: Mayamba, 2021.");
  // só o título principal em negrito (o subtítulo não)
  assert.ok(b.parts.some((p) => p.b && p.t === "Introdução à programação"));
  assert.ok(!b.parts.some((p) => p.b && p.t.includes("conceitos")));
  assert.equal(
    formatReference(article, "abnt").text,
    "NETO, Paulo. Algoritmos de ordenação no ensino. Revista Angolana de Ciência, v. 4, n. 2, p. 10-25, 2019. DOI: 10.1234/rac.2019.42."
  );
  const thesis: Source = { type: "tese", title: "Ensino a distância em Angola", authors: [{ family: "Lopes", given: "Rita" }], year: 2022, institution: "Universidade Agostinho Neto", city: "Luanda", degree: "mestrado" };
  assert.equal(formatReference(thesis, "abnt").text, "LOPES, Rita. Ensino a distância em Angola. 2022. Dissertação (Mestrado) – Universidade Agostinho Neto, Luanda, 2022.");
  const site: Source = { type: "website", title: "Calendário académico", authors: [{ family: "Universidade Agostinho Neto" }], year: 2025, url: "https://example.org/cal", accessed: "2026-03-05" };
  assert.equal(formatReference(site, "abnt").text, "UNIVERSIDADE AGOSTINHO NETO. Calendário académico. 2025. Disponível em: https://example.org/cal. Acesso em: 5 mar. 2026.");
  // quatro ou mais autores: et al.
  const many = { ...book, authors: [...book.authors, { family: "Lopes", given: "R." }, { family: "Dias", given: "M." }] };
  assert.match(formatReference(many, "abnt").text, /^SILVA, João Manuel et al\. /);
  // sem local nem editora: [S. l.]: [s. n.]
  assert.match(formatReference({ ...book, city: null, publisher: null }, "abnt").text, /\[S\. l\.\]: \[s\. n\.\], 2021\./);
});

test("APA 7: livro e artigo", () => {
  assert.equal(formatReference(book, "apa").text, "Silva, J. M., & Costa, A. (2021). Introdução à programação: conceitos e prática (2.ª ed.). Mayamba.");
  assert.equal(
    formatReference(article, "apa").text,
    "Neto, P. (2019). Algoritmos de ordenação no ensino. Revista Angolana de Ciência, 4(2), 10–25. https://doi.org/10.1234/rac.2019.42"
  );
  assert.ok(formatReference(article, "apa").parts.some((p) => p.i && p.t === "Revista Angolana de Ciência"));
});

test("nada é inventado: campos em falta são avisados", () => {
  const partial: Source = { type: "artigo", title: "Um estudo", authors: [], year: null };
  for (const style of ["abnt", "apa"] as const) {
    const ref = formatReference(partial, style);
    assert.deepEqual(ref.missing, ["autor", "ano", "revista", "volume"]);
    assert.ok(!/undefined|null|NaN/.test(ref.text), ref.text);
  }
  const site: Source = { type: "website", title: "x", authors: [{ family: "BNA" }], year: 2025, url: "https://example.org" };
  assert.deepEqual(missingFields(site, "apa"), []);
  assert.deepEqual(missingFields(site, "abnt"), ["data de acesso"]);
});

test("citações no texto (NBR 10520:2023 e APA)", () => {
  assert.equal(inTextCitation(book, "abnt"), "(Silva; Costa, 2021)");
  assert.equal(inTextCitation(book, "apa"), "(Silva & Costa, 2021)");
  const four = { ...book, authors: [...book.authors, { family: "Lopes" }, { family: "Dias" }] };
  assert.equal(inTextCitation(four, "abnt"), "(Silva et al., 2021)");
  assert.equal(inTextCitation({ ...book, year: null }, "abnt"), "(Silva; Costa, [s. d.])");
  assert.deepEqual(sortForStyle([{ source: book }, { source: article }]).map((x) => x.source.authors[0].family), ["Neto", "Silva"]);
  assert.deepEqual(parseAuthors("Silva, João; Banco Nacional de Angola"), [{ family: "Silva", given: "João" }, { family: "Banco Nacional de Angola" }]);
});

test("estrutura: blocos, papéis e palavras", () => {
  assert.deepEqual(parseBlocks("## Contexto\nLinha um\nlinha dois\n\n- item A\n> citação longa\n> continua\n\nFim."), [
    { type: "h", text: "Contexto" },
    { type: "p", text: "Linha um linha dois" },
    { type: "li", text: "item A" },
    { type: "q", text: "citação longa continua" },
    { type: "p", text: "Fim." },
  ]);
  assert.equal(wordCount("O João-Pedro estudou 3 horas, em Luanda."), 7);
  assert.deepEqual(["Capa", "Resumo", "Introdução", "Anexos", "Referências", "Dedicatória"].map(sectionRole), ["auto", "pre", "text", "post", "auto", "pre"]);
});

const cover = { title: "Uso de IA <no> ensino & aprendizagem", kindLabel: "Trabalho de investigação", author: "Ana Silva", institution: "Universidade Agostinho Neto", course: "Engenharia Informática", city: "Luanda", year: "2026" };
const sections = [
  { title: "Capa", content: "ignorado" },
  { title: "Resumo", content: "Texto do resumo." },
  { title: "Introdução", content: "## Contexto\nTexto com \u0007 controlo.\n- ponto\n> citação longa de teste" },
  { title: "Conclusão", content: "Fim." },
  { title: "Anexos", content: "Anexo A" },
];
const refs = [formatReference(book, "abnt").parts];

test("documento ABNT: capa, folha de rosto, sumário, secções numeradas, referências, anexos", () => {
  const nodes = buildDocument("abnt", cover, sections, refs);
  const heads = nodes.filter((n) => n.type === "heading").map((n) => (n as { text: string }).text);
  assert.deepEqual(heads, ["RESUMO", "SUMÁRIO", "1 INTRODUÇÃO", "1.1 Contexto", "2 CONCLUSÃO", "REFERÊNCIAS", "ANEXOS"]);
  assert.ok(nodes.some((n) => n.type === "nature" && n.text.includes("Engenharia Informática")));
  assert.ok(!JSON.stringify(nodes).includes("ignorado"), "o texto da capa não entra");
  const toc = nodes.find((n) => n.type === "toc");
  assert.deepEqual(toc && toc.type === "toc" ? toc.entries.map((e) => e.text) : [], ["1 INTRODUÇÃO", "1.1 Contexto", "2 CONCLUSÃO", "REFERÊNCIAS", "ANEXOS"]);
});

test("documento APA: página de título, Introdução sem título, Referências", () => {
  const nodes = buildDocument("apa", cover, sections, [formatReference(book, "apa").parts]);
  const heads = nodes.filter((n) => n.type === "heading").map((n) => (n as { text: string }).text);
  assert.deepEqual(heads, ["Resumo", "Contexto", "Conclusão", "Referências", "Anexos"]);
  assert.ok(!nodes.some((n) => n.type === "toc"));
});

test("docx: zip válido (ABNT e APA)", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  for (const norm of ["abnt", "apa"] as const) {
    const bytes = buildDocx({ norm, cover, sections, references: [formatReference(book, norm).parts] });
    assert.equal(bytes[0], 0x50);
    assert.equal(bytes[1], 0x4b);
    const out = process.env.DOCX_OUT;
    if (out) writeFileSync(out.replace(".docx", `-${norm}.docx`), bytes);
  }
  assert.equal(fileSlug("Uso da IA no ensino — Ângola!"), "uso-da-ia-no-ensino-angola");
});

import { parsePlanDraft } from "./structure.ts";

test("plano gerado pela AI → campos", () => {
  const draft = "Aqui está:\n### Tema\nTelemóveis e estudo.\n### Pergunta de partida\nComo…?\n### Objetivos\nObjetivo geral: X\n- a\n- b\n### Outra coisa\nignorar";
  assert.deepEqual(parsePlanDraft(draft), { theme: "Telemóveis e estudo.", question: "Como…?", objectives: "Objetivo geral: X\n- a\n- b" });
});
