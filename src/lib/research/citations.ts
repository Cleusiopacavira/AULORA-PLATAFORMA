/*
 * AULORA Research — referências e citações nas normas usadas em Angola:
 *   * ABNT — referências NBR 6023:2018, citações NBR 10520:2023;
 *   * APA 7.ª edição.
 *
 * Regra: só se usam os metadados REAIS da fonte. Nada é inventado nem completado:
 * quando falta um dado obrigatório, a referência sai sem ele e `missing` diz o que falta.
 * (As marcas [S. l.] e [s. n.] da ABNT só indicam "local/editora não identificados".)
 */

export type CitationStyle = "abnt" | "apa";
export const STYLE_LABEL: Record<CitationStyle, string> = { abnt: "ABNT", apa: "APA 7" };
export const STYLE_FULL: Record<CitationStyle, string> = {
  abnt: "ABNT (NBR 6023:2018, NBR 10520:2023, NBR 14724:2011)",
  apa: "APA 7.ª edição",
};

export type SourceType = "livro" | "artigo" | "tese" | "website" | "relatorio";
export const SOURCE_TYPE_LABEL: Record<SourceType, string> = { livro: "Livro", artigo: "Artigo científico", tese: "Tese / dissertação", website: "Website", relatorio: "Relatório" };

/** Autor: pessoa (apelido + nomes) ou entidade (só `family`, ex.: "Banco Nacional de Angola"). */
export type Author = { family: string; given?: string };

export type Source = {
  type: SourceType;
  title: string;
  authors: Author[];
  year?: number | null;
  publisher?: string | null;
  city?: string | null;
  edition?: string | null;
  journal?: string | null;
  volume?: string | null;
  issue?: string | null;
  pages?: string | null;
  doi?: string | null;
  url?: string | null;
  /** Data de acesso (documentos online), AAAA-MM-DD. */
  accessed?: string | null;
  institution?: string | null;
  /** Teses: "licenciatura" | "mestrado" | "doutoramento". */
  degree?: string | null;
  /** Relatórios: número. */
  number?: string | null;
};

/** Pedaço de texto da referência: itálico (APA) ou negrito (destaque ABNT). */
export type Part = { t: string; i?: boolean; b?: boolean };
export type Reference = { parts: Part[]; text: string; missing: string[] };

const clean = (s?: string | null) => (s ?? "").replace(/\s+/g, " ").trim();
const initials = (given?: string) =>
  clean(given)
    .split(/\s+/)
    .filter(Boolean)
    .map((n) => n.split("-").map((p) => `${p[0].toUpperCase()}.`).join("-"))
    .join(" ");
const isOrg = (a: Author) => !clean(a.given);
const named = (list: Author[]) => list.filter((a) => clean(a.family));
const doiUrl = (doi: string) => (/^https?:\/\//i.test(doi) ? doi : `https://doi.org/${doi.replace(/^doi:\s*/i, "")}`);
const doiBare = (doi: string) => doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
const endDot = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const upper = (s: string) => s.toLocaleUpperCase("pt");
const MONTHS_ABNT = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

function parseDate(d?: string | null): Date | null {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const date = new Date(`${d}T12:00:00Z`);
  return isNaN(date.getTime()) ? null : date;
}

const DEGREE: Record<string, { apa: string; abnt: string }> = {
  licenciatura: { apa: "Trabalho de fim de curso", abnt: "Trabalho de Conclusão de Curso (Licenciatura)" },
  mestrado: { apa: "Dissertação de mestrado", abnt: "Dissertação (Mestrado)" },
  doutoramento: { apa: "Tese de doutoramento", abnt: "Tese (Doutoramento)" },
};

/** Campos obrigatórios em falta para a norma escolhida. */
export function missingFields(s: Source, style: CitationStyle): string[] {
  const m: string[] = [];
  if (!clean(s.title)) m.push("título");
  if (!named(s.authors).length) m.push("autor");
  if (!s.year) m.push("ano");
  if (s.type === "livro" && !clean(s.publisher)) m.push("editora");
  if (s.type === "livro" && style === "abnt" && !clean(s.city)) m.push("local de publicação");
  if (s.type === "artigo") {
    if (!clean(s.journal)) m.push("revista");
    if (!clean(s.volume)) m.push("volume");
  }
  if (s.type === "tese") {
    if (!clean(s.institution)) m.push("instituição");
    if (!s.degree || !DEGREE[s.degree]) m.push("grau académico");
  }
  if (s.type === "relatorio" && !clean(s.publisher) && !clean(s.institution)) m.push("entidade que publica");
  if (s.type === "website" && !clean(s.url)) m.push("endereço (URL)");
  // ABNT: todo o documento consultado online leva "Acesso em".
  if (style === "abnt" && clean(s.url) && !parseDate(s.accessed)) m.push("data de acesso");
  return m;
}

class Builder {
  parts: Part[] = [];
  add(t: string, f: { i?: boolean; b?: boolean } = {}) {
    if (t) this.parts.push({ t, ...(f.i ? { i: true } : {}), ...(f.b ? { b: true } : {}) });
    return this;
  }
}

/* ======================= ABNT (NBR 6023:2018) ======================= */

function authorsAbnt(list: Author[]): string {
  const names = named(list).map((a) => (isOrg(a) ? upper(clean(a.family)) : `${upper(clean(a.family))}, ${clean(a.given)}`));
  if (names.length === 0) return "";
  // Até três autores: todos; quatro ou mais: o primeiro seguido de et al. (permitido pela NBR 6023:2018).
  return names.length > 3 ? `${names[0]} et al` : names.join("; ");
}

/** Título em destaque (negrito); o subtítulo, depois de ":", fica sem destaque. */
function titleAbnt(b: Builder, title: string) {
  const i = title.indexOf(":");
  if (i > 0) b.add(title.slice(0, i).trim(), { b: true }).add(`: ${title.slice(i + 1).trim()}`);
  else b.add(title, { b: true });
}

function imprint(s: Source): string {
  const place = clean(s.city) || "[S. l.]";
  const pub = clean(s.publisher) || clean(s.institution) || "[s. n.]";
  return [`${place}: ${pub}`, s.year ? String(s.year) : ""].filter(Boolean).join(", ");
}

function onlineAbnt(b: Builder, s: Source) {
  if (!clean(s.url)) return;
  b.add(` Disponível em: ${clean(s.url)}.`);
  const d = parseDate(s.accessed);
  if (d) b.add(` Acesso em: ${d.getUTCDate()} ${MONTHS_ABNT[d.getUTCMonth()]} ${d.getUTCFullYear()}.`);
}

function abnt(s: Source): Part[] {
  const b = new Builder();
  const who = authorsAbnt(s.authors);
  const title = clean(s.title);
  if (who) b.add(`${endDot(who)} `);
  if (s.type === "artigo") {
    b.add(`${endDot(title)} `);
    if (clean(s.journal)) b.add(clean(s.journal), { b: true });
    const bits = [
      clean(s.volume) && `v. ${clean(s.volume)}`,
      clean(s.issue) && `n. ${clean(s.issue)}`,
      clean(s.pages) && `p. ${clean(s.pages).replace(/–/g, "-")}`,
      s.year ? String(s.year) : "",
    ].filter(Boolean);
    if (bits.length) b.add(`, ${bits.join(", ")}`);
    b.add(".");
    if (clean(s.doi)) b.add(` DOI: ${doiBare(clean(s.doi))}.`);
  } else if (s.type === "tese") {
    titleAbnt(b, title);
    b.add(". ");
    if (s.year) b.add(`${s.year}. `);
    const deg = s.degree && DEGREE[s.degree] ? DEGREE[s.degree].abnt : "";
    const tail = [clean(s.institution), clean(s.city), s.year ? String(s.year) : ""].filter(Boolean).join(", ");
    b.add([deg, tail].filter(Boolean).join(" – "));
    b.add(".");
  } else {
    titleAbnt(b, title);
    b.add(". ");
    if (s.type === "livro" && clean(s.edition)) b.add(/^\d+$/.test(clean(s.edition)) ? `${clean(s.edition)}. ed. ` : `${endDot(clean(s.edition))} `);
    if (s.type === "website") {
      const bits = [clean(s.publisher), s.year ? String(s.year) : ""].filter(Boolean).join(", ");
      if (bits) b.add(`${bits}.`);
    } else {
      b.add(`${imprint(s)}.`);
      if (s.type === "relatorio" && clean(s.number)) b.add(` (Relatório n. ${clean(s.number)}).`);
    }
    if (clean(s.doi)) b.add(` DOI: ${doiBare(clean(s.doi))}.`);
  }
  onlineAbnt(b, s);
  return b.parts;
}

/* ======================= APA 7 ======================= */

function authorsApa(list: Author[]): string {
  const names = named(list).map((a) => (isOrg(a) ? clean(a.family) : `${clean(a.family)}, ${initials(a.given)}`));
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length <= 20) return `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}`;
  return `${names.slice(0, 19).join(", ")}, . . . ${names[names.length - 1]}`;
}

function apa(s: Source): Part[] {
  const b = new Builder();
  const who = authorsApa(s.authors);
  const year = s.year ? `(${s.year}).` : "(s.d.).";
  const title = clean(s.title);
  // Sem autor, o título passa para a posição do autor (regra APA).
  if (who) b.add(`${endDot(who)} ${year} `);
  if (s.type === "artigo") {
    b.add(who ? `${endDot(title)} ` : `${endDot(title)} ${year} `);
    if (clean(s.journal)) b.add(clean(s.journal), { i: true });
    if (clean(s.volume)) b.add(", ").add(clean(s.volume), { i: true });
    if (clean(s.issue)) b.add(`(${clean(s.issue)})`);
    if (clean(s.pages)) b.add(`, ${clean(s.pages).replace(/-/g, "–")}`);
    b.add(".");
  } else {
    b.add(title, { i: true });
    const extra: string[] = [];
    if (s.type === "livro" && clean(s.edition)) extra.push(/^\d+$/.test(clean(s.edition)) ? `${clean(s.edition)}.ª ed.` : clean(s.edition));
    if (s.type === "relatorio" && clean(s.number)) extra.push(`Relatório n.º ${clean(s.number)}`);
    if (extra.length) b.add(` (${extra.join(", ")})`);
    if (s.type === "tese") {
      const deg = s.degree && DEGREE[s.degree] ? DEGREE[s.degree].apa : "";
      const inst = clean(s.institution);
      if (deg || inst) b.add(` [${[deg, inst].filter(Boolean).join(", ")}]`);
    }
    b.add(".");
    if (!who) b.add(` ${year}`);
    const pub = s.type === "tese" ? "" : clean(s.publisher) || (s.type === "relatorio" ? clean(s.institution) : "");
    if (pub && pub !== who) b.add(` ${endDot(pub)}`);
  }
  if (clean(s.doi)) b.add(` ${doiUrl(clean(s.doi))}`);
  else if (clean(s.url)) b.add(` ${clean(s.url)}`);
  return b.parts;
}

/* ======================= comum ======================= */

export function formatReference(s: Source, style: CitationStyle): Reference {
  const raw = style === "abnt" ? abnt(s) : apa(s);
  const parts = raw.map((p) => ({ ...p, t: p.t.replace(/\s{2,}/g, " ").replace(/\.\./g, ".") }));
  if (parts.length) parts[parts.length - 1] = { ...parts[parts.length - 1], t: parts[parts.length - 1].t.trimEnd() };
  return { parts, text: parts.map((p) => p.t).join(""), missing: missingFields(s, style) };
}

/**
 * Citação no texto (autor-data):
 *   ABNT (NBR 10520:2023): (Silva, 2021) · (Silva; Costa, 2021) · (Silva et al., 2021)
 *   APA 7: (Silva, 2021) · (Silva & Costa, 2021) · (Silva et al., 2021)
 */
export function inTextCitation(s: Source, style: CitationStyle): string {
  const fam = named(s.authors).map((a) => clean(a.family));
  const short = clean(s.title).split(" ").slice(0, 4).join(" ");
  if (style === "abnt") {
    const year = s.year ? String(s.year) : "[s. d.]";
    const who = fam.length === 0 ? upper(short) : fam.length <= 3 ? fam.join("; ") : `${fam[0]} et al.`;
    return `(${who}, ${year})`;
  }
  const year = s.year ? String(s.year) : "s.d.";
  const who = fam.length === 0 ? short : fam.length === 1 ? fam[0] : fam.length === 2 ? `${fam[0]} & ${fam[1]}` : `${fam[0]} et al.`;
  return `(${who}, ${year})`;
}

/** Lista de referências por ordem alfabética (ABNT e APA). */
export function sortForStyle<T extends { source: Source }>(items: T[]): T[] {
  const key = (s: Source) => `${(named(s.authors)[0]?.family ?? s.title).toLocaleLowerCase("pt")} ${s.year ?? 0}`;
  return [...items].sort((a, b) => key(a.source).localeCompare(key(b.source), "pt"));
}

/** Converte um estilo antigo (ou desconhecido) para uma norma suportada. */
export const normOf = (s: unknown): CitationStyle => (s === "apa" ? "apa" : "abnt");

/** "Silva, João; Banco Nacional de Angola" → autores (apelido, nomes; entidade sem vírgula). */
export function parseAuthors(text: string): Author[] {
  return text
    .split(/;|\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((x) => {
      const i = x.indexOf(",");
      return i === -1 ? { family: x.slice(0, 150) } : { family: x.slice(0, i).trim().slice(0, 150), given: x.slice(i + 1).trim().slice(0, 150) };
    })
    .filter((a) => a.family);
}

export const authorsToText = (list: Author[]) => list.map((a) => (clean(a.given) ? `${clean(a.family)}, ${clean(a.given)}` : clean(a.family))).join("; ");
