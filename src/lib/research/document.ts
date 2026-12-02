/*
 * AULORA Research — estrutura do documento final segundo a norma escolhida.
 * Usado pelo DOCX e pela versão de impressão (PDF), para saírem iguais.
 *
 * ABNT (NBR 14724:2011): capa → folha de rosto → pré-textuais → sumário → textuais numerados
 *   (1 INTRODUÇÃO, 1.1 Subsecção) → REFERÊNCIAS → apêndices/anexos.
 * APA 7 (trabalho de estudante): página de título → resumo → corpo (o título repete-se no início;
 *   "Introdução" não leva título) → Referências → apêndices.
 */

import type { CitationStyle, Part } from "./citations";
import { parseBlocks, sectionRole, untitled } from "./structure.ts";

export type Cover = {
  title: string;
  kindLabel: string;
  author: string;
  institution?: string | null;
  course?: string | null;
  subject?: string | null;
  advisor?: string | null;
  city?: string | null;
  year: string;
};

export type DocNode =
  /** Linha centrada (capa/página de título). `gap` = linhas em branco antes. */
  | { type: "center"; text: string; bold?: boolean; caps?: boolean; gap?: number }
  /** Natureza do trabalho na folha de rosto (recuada para a direita, espaço simples). */
  | { type: "nature"; text: string; gap?: number }
  | { type: "heading"; text: string; level: 1 | 2; align: "left" | "center"; toc: boolean; pageBreak: boolean }
  | { type: "para"; text: string; indent: boolean; align?: "right" }
  | { type: "li"; text: string }
  | { type: "quote"; text: string }
  | { type: "ref"; parts: Part[] }
  | { type: "toc"; entries: { text: string; level: 1 | 2 }[] }
  | { type: "break" };

const up = (s: string) => s.toLocaleUpperCase("pt");
const has = (s?: string | null): s is string => !!s && !!s.trim();

export function buildDocument(
  norm: CitationStyle,
  cover: Cover,
  sections: { title: string; content: string }[],
  references: Part[][]
): DocNode[] {
  const nodes: DocNode[] = [];
  const pre = sections.filter((s) => sectionRole(s.title) === "pre");
  const text = sections.filter((s) => sectionRole(s.title) === "text");
  const post = sections.filter((s) => sectionRole(s.title) === "post");
  const refTitle = norm === "abnt" ? "REFERÊNCIAS" : "Referências";

  const body = (content: string, opts: { number?: string; noIndent?: boolean; right?: boolean }) => {
    let sub = 0;
    for (const b of parseBlocks(content)) {
      if (b.type === "h") {
        sub++;
        nodes.push({ type: "heading", text: opts.number ? `${opts.number}.${sub} ${b.text}` : b.text, level: 2, align: "left", toc: norm === "abnt" && !!opts.number, pageBreak: false });
      } else if (b.type === "li") nodes.push({ type: "li", text: b.text });
      else if (b.type === "q") nodes.push({ type: "quote", text: b.text });
      else nodes.push({ type: "para", text: b.text, indent: !opts.noIndent && !opts.right, ...(opts.right ? { align: "right" as const } : {}) });
    }
  };

  if (norm === "abnt") {
    /* Capa */
    if (has(cover.institution)) nodes.push({ type: "center", text: up(cover.institution), bold: true });
    if (has(cover.course)) nodes.push({ type: "center", text: up(cover.course), bold: true });
    nodes.push({ type: "center", text: up(cover.author), gap: 6 });
    nodes.push({ type: "center", text: up(cover.title), bold: true, gap: 8 });
    if (has(cover.city)) nodes.push({ type: "center", text: cover.city, gap: 12 });
    nodes.push({ type: "center", text: cover.year, gap: has(cover.city) ? 0 : 12 });
    nodes.push({ type: "break" });

    /* Folha de rosto */
    nodes.push({ type: "center", text: up(cover.author) });
    nodes.push({ type: "center", text: up(cover.title), bold: true, gap: 8 });
    const nature = [
      `${cover.kindLabel} apresentado`,
      has(cover.course) ? ` ao curso de ${cover.course}` : "",
      has(cover.institution) ? `, ${cover.institution}` : "",
      has(cover.subject) ? `, no âmbito da disciplina de ${cover.subject}` : "",
      ", como requisito de avaliação.",
    ].join("");
    nodes.push({ type: "nature", text: nature, gap: 4 });
    if (has(cover.advisor)) nodes.push({ type: "nature", text: `Orientador(a): ${cover.advisor}`, gap: 1 });
    if (has(cover.city)) nodes.push({ type: "center", text: cover.city, gap: 8 });
    nodes.push({ type: "center", text: cover.year, gap: has(cover.city) ? 0 : 8 });

    /* Pré-textuais: títulos centrados, sem número, fora do sumário */
    for (const s of pre) {
      nodes.push({ type: "break" });
      if (!untitled(s.title)) nodes.push({ type: "heading", text: up(s.title), level: 1, align: "center", toc: false, pageBreak: false });
      body(s.content, { noIndent: /^(resumo|abstract|resumen)/i.test(s.title), right: untitled(s.title) });
    }

    /* Sumário (no Word é um campo que se atualiza com as páginas) */
    const entries: { text: string; level: 1 | 2 }[] = [];
    text.forEach((s, i) => {
      entries.push({ text: `${i + 1} ${up(s.title)}`, level: 1 });
      let sub = 0;
      for (const b of parseBlocks(s.content)) if (b.type === "h") entries.push({ text: `${i + 1}.${++sub} ${b.text}`, level: 2 });
    });
    if (references.length) entries.push({ text: refTitle, level: 1 });
    for (const s of post) entries.push({ text: up(s.title), level: 1 });
    nodes.push({ type: "break" });
    nodes.push({ type: "heading", text: "SUMÁRIO", level: 1, align: "center", toc: false, pageBreak: false });
    nodes.push({ type: "toc", entries });

    /* Textuais: secções primárias numeradas, em maiúsculas, cada uma em página nova */
    text.forEach((s, i) => {
      nodes.push({ type: "heading", text: `${i + 1} ${up(s.title)}`, level: 1, align: "left", toc: true, pageBreak: true });
      body(s.content, { number: String(i + 1) });
    });
  } else {
    /* APA: página de título */
    nodes.push({ type: "center", text: cover.title, bold: true, gap: 4 });
    nodes.push({ type: "center", text: cover.author, gap: 1 });
    const affiliation = [cover.course, cover.institution].filter(has).join(", ");
    if (affiliation) nodes.push({ type: "center", text: affiliation });
    if (has(cover.subject)) nodes.push({ type: "center", text: cover.subject });
    if (has(cover.advisor)) nodes.push({ type: "center", text: cover.advisor });
    nodes.push({ type: "center", text: [cover.city, cover.year].filter(has).join(", ") });

    for (const s of pre) {
      nodes.push({ type: "break" });
      nodes.push({ type: "heading", text: s.title, level: 1, align: "center", toc: false, pageBreak: false });
      body(s.content, { noIndent: /^(resumo|abstract|resumen)/i.test(s.title), right: untitled(s.title) });
    }

    nodes.push({ type: "break" });
    nodes.push({ type: "center", text: cover.title, bold: true });
    for (const s of text) {
      // APA: a introdução não leva título (o título do trabalho faz esse papel).
      if (!/^introdu[cç][aã]o$/i.test(s.title.trim())) nodes.push({ type: "heading", text: s.title, level: 1, align: "center", toc: false, pageBreak: false });
      body(s.content, {});
    }
  }

  if (references.length) {
    nodes.push({ type: "heading", text: refTitle, level: 1, align: "center", toc: norm === "abnt", pageBreak: true });
    for (const r of references) nodes.push({ type: "ref", parts: r });
  }
  for (const s of post) {
    nodes.push({ type: "heading", text: norm === "abnt" ? up(s.title) : s.title, level: 1, align: "center", toc: norm === "abnt", pageBreak: true });
    body(s.content, {});
  }
  return nodes;
}

/** Medidas de cada norma (usadas no DOCX e no PDF). */
export const LAYOUT: Record<CitationStyle, { marginsCm: { top: number; right: number; bottom: number; left: number }; line: number; indentCm: number; refLine: number; refHanging: boolean; quoteIndentCm: number; quoteSmall: boolean; justify: boolean }> = {
  // NBR 14724: margens 3/2/2/3 cm, letra 12, espaço 1,5; citações longas recuadas 4 cm, letra menor e espaço simples;
  // referências em espaço simples, alinhadas à esquerda, separadas por uma linha em branco.
  abnt: { marginsCm: { top: 3, right: 2, bottom: 2, left: 3 }, line: 1.5, indentCm: 1.25, refLine: 1, refHanging: false, quoteIndentCm: 4, quoteSmall: true, justify: true },
  // APA 7: margens 2,54 cm, espaço duplo, recuo de 1,27 cm, texto alinhado à esquerda; referências com recuo francês.
  apa: { marginsCm: { top: 2.54, right: 2.54, bottom: 2.54, left: 2.54 }, line: 2, indentCm: 1.27, refLine: 2, refHanging: true, quoteIndentCm: 1.27, quoteSmall: false, justify: false },
};
