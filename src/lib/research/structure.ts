/* AULORA Research — estrutura de um trabalho e utilitários de texto (sem dependências). */

export type ProjectKind = "trabalho" | "tfc" | "artigo" | "relatorio" | "monografia";
export const KIND_LABEL: Record<ProjectKind, string> = {
  trabalho: "Trabalho de investigação",
  tfc: "Trabalho de fim de curso",
  artigo: "Artigo científico",
  relatorio: "Relatório",
  monografia: "Monografia",
};

export type ResearchStatus = "ideia" | "em_curso" | "revisao" | "concluido";
export const RESEARCH_STATUS: Record<ResearchStatus, { label: string; cls: string }> = {
  ideia: { label: "Ideia", cls: "bg-slate-100 text-slate-600" },
  em_curso: { label: "Em curso", cls: "bg-amber-50 text-amber-700" },
  revisao: { label: "Em revisão", cls: "bg-sky-50 text-sky-700" },
  concluido: { label: "Concluído", cls: "bg-emerald-50 text-emerald-700" },
};

/** Estrutura inicial (ajustável: o estudante pode renomear, reordenar, juntar e apagar). */
export const DEFAULT_SECTIONS: Record<ProjectKind, string[]> = {
  trabalho: ["Capa", "Resumo", "Introdução", "Revisão da literatura", "Metodologia", "Resultados", "Discussão", "Conclusão", "Anexos"],
  tfc: ["Capa", "Dedicatória", "Agradecimentos", "Resumo", "Abstract", "Introdução", "Fundamentação teórica", "Metodologia", "Apresentação e discussão dos resultados", "Conclusões e recomendações", "Apêndices", "Anexos"],
  monografia: ["Capa", "Resumo", "Introdução", "Fundamentação teórica", "Metodologia", "Análise e discussão", "Conclusão", "Anexos"],
  artigo: ["Título e autores", "Resumo", "Introdução", "Materiais e métodos", "Resultados", "Discussão", "Conclusão"],
  relatorio: ["Capa", "Introdução", "Objetivos", "Procedimento", "Resultados", "Análise", "Conclusão", "Anexos"],
};

export type PlanField = "guidelines" | "theme" | "problem" | "question" | "objectives" | "hypotheses" | "justification" | "methodology";
export const PLAN_FIELDS: { key: PlanField; label: string; hint: string; max: number }[] = [
  {
    key: "guidelines",
    label: "Especificações do trabalho",
    hint: "Orientações do docente ou da instituição: número de páginas, tópicos obrigatórios, regras. A AI segue isto ao escrever.",
    max: 5000,
  },
  { key: "theme", label: "Tema", hint: "O assunto geral do trabalho.", max: 1000 },
  { key: "problem", label: "Problema de investigação", hint: "O que está por resolver ou por perceber, e porquê importa.", max: 3000 },
  { key: "question", label: "Pergunta de partida", hint: "Uma pergunta clara, específica e possível de responder.", max: 1000 },
  { key: "objectives", label: "Objetivos", hint: "Objetivo geral e objetivos específicos (um por linha).", max: 3000 },
  { key: "hypotheses", label: "Hipóteses", hint: "Respostas provisórias à pergunta (se o tipo de estudo as tiver).", max: 3000 },
  { key: "justification", label: "Justificação", hint: "Porque vale a pena estudar isto (relevância académica e social).", max: 3000 },
  { key: "methodology", label: "Metodologia", hint: "Tipo de estudo, população/amostra, instrumentos, recolha e análise de dados.", max: 5000 },
];

/** Dados da capa e da folha de rosto (o que faltar não aparece — nada é inventado). */
export type CoverField = "institution" | "course" | "advisor" | "city";
export const COVER_FIELDS: { key: CoverField; label: string; max: number; placeholder: string }[] = [
  { key: "institution", label: "Instituição", max: 200, placeholder: "Ex.: Universidade Agostinho Neto" },
  { key: "course", label: "Curso", max: 150, placeholder: "Ex.: Engenharia Informática" },
  { key: "advisor", label: "Orientador(a) / docente", max: 150, placeholder: "Ex.: Prof. Doutor …" },
  { key: "city", label: "Local", max: 100, placeholder: "Ex.: Luanda" },
];

/**
 * Papel de cada capítulo na estrutura (NBR 14724 / APA):
 *   auto — gerado automaticamente (capa, folha de rosto, sumário, referências): o texto não se exporta
 *   pre  — pré-textual (dedicatória, agradecimentos, epígrafe, resumo, abstract, listas)
 *   post — pós-textual (glossário, apêndices, anexos)
 *   text — textual (introdução, desenvolvimento, conclusão): numerado na ABNT
 */
export type SectionRole = "auto" | "pre" | "post" | "text";
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export function sectionRole(title: string): SectionRole {
  const t = plain(title);
  if (/^(capa|folha de rosto|sumario|indice|referencias( bibliograficas)?|titulo e autores)$/.test(t)) return "auto";
  if (/^(dedicatoria|agradecimentos?|epigrafe|resumo|abstract|resumen|lista d|errata)/.test(t)) return "pre";
  if (/^(apendices?|anexos?|glossario)/.test(t)) return "post";
  return "text";
}
/** Dedicatória e epígrafe não levam título (NBR 14724). */
export const untitled = (title: string) => /^(dedicatoria|epigrafe)/.test(plain(title));

export type Block = { type: "h" | "p" | "li" | "q"; text: string };

/** Texto do editor → blocos: "## Título" é subtítulo, "- item" é lista, "> texto" é citação longa, linhas em branco separam parágrafos. */
export function parseBlocks(content: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: "p", text: para.join(" ").trim() });
    para = [];
  };
  let prevQuote = false;
  for (const raw of content.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    const isQuote = /^>/.test(line);
    if (!line) {
      flush();
    } else if (/^#{1,3}\s+/.test(line)) {
      flush();
      blocks.push({ type: "h", text: line.replace(/^#{1,3}\s+/, "") });
    } else if (/^>/.test(line)) {
      flush();
      const text = line.replace(/^>\s*/, "");
      const last = blocks[blocks.length - 1];
      // linhas ">" seguidas formam a mesma citação
      if (last?.type === "q" && prevQuote) last.text += ` ${text}`;
      else blocks.push({ type: "q", text });
    } else if (/^[-•*]\s+/.test(line)) {
      flush();
      blocks.push({ type: "li", text: line.replace(/^[-•*]\s+/, "") });
    } else {
      para.push(line);
    }
    prevQuote = isQuote;
  }
  flush();
  return blocks.filter((b) => b.text);
}

/**
 * Plano gerado pela AI ("### Tema", texto, "### Pergunta de partida", texto…) → campos do plano.
 * Secções desconhecidas são ignoradas.
 */
export function parsePlanDraft(text: string): Partial<Record<PlanField, string>> {
  const out: Partial<Record<PlanField, string>> = {};
  const key = (label: string) => {
    const l = plain(label).replace(/[:*]/g, "").trim();
    return PLAN_FIELDS.find((f) => f.key !== "guidelines" && (plain(f.label) === l || l.startsWith(plain(f.label))))?.key;
  };
  let current: PlanField | undefined;
  let buf: string[] = [];
  const flush = () => {
    if (current && buf.join("\n").trim()) out[current] = buf.join("\n").trim();
    buf = [];
  };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const m = /^#{2,4}\s+(.+)$/.exec(line.trim());
    if (m) {
      flush();
      current = key(m[1]);
    } else if (current) buf.push(line);
  }
  flush();
  return out;
}

export function wordCount(text: string): number {
  return (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
}
