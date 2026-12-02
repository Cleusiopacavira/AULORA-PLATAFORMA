/*
 * AULORA Research — exportação para DOCX sem dependências.
 * Um .docx é um ZIP com ficheiros XML (Office Open XML). Aqui o ZIP é escrito sem compressão
 * ("store"), com CRC-32 — formato válido que o Word, o LibreOffice e o Google Docs abrem.
 */

import type { CitationStyle, Part } from "./citations";
import { LAYOUT, buildDocument, type Cover, type DocNode } from "./document.ts";

/* ---------------- ZIP (store) ---------------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipStore(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // versão
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true); // store
    local.setUint16(10, 0, true);
    local.setUint16(12, 0x21, true); // data DOS fixa (1980-01-01)
    local.setUint32(14, crc, true);
    local.setUint32(18, f.data.length, true);
    local.setUint32(22, f.data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), name, f.data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, 0, true);
    cd.setUint16(14, 0x21, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, f.data.length, true);
    cd.setUint32(24, f.data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + f.data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let p = 0;
  for (const c of all) {
    out.set(c, p);
    p += c.length;
  }
  return out;
}

/* ---------------- Documento ---------------- */

const esc = (s: string) =>
  s
    // remove caracteres de controlo que o XML não aceita
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const cm = (v: number) => Math.round(v * 567); // centímetros → twips
const line = (v: number) => Math.round(v * 240); // espaçamento (1 = simples)

const run = (text: string, o: { b?: boolean; i?: boolean; caps?: boolean; size?: number } = {}) => {
  const rpr = [o.b ? "<w:b/>" : "", o.i ? "<w:i/>" : "", o.caps ? "<w:caps/>" : "", o.size ? `<w:sz w:val="${o.size}"/><w:szCs w:val="${o.size}"/>` : ""].join("");
  return `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
};

type POpts = {
  style?: string;
  align?: "center" | "both" | "left" | "right";
  pageBreak?: boolean;
  ind?: { left?: number; hanging?: number; firstLine?: number };
  spacing?: { before?: number; after?: number; line?: number };
};
const para = (runs: string, o: POpts = {}) => {
  const ind = o.ind
    ? `<w:ind${o.ind.left !== undefined ? ` w:left="${o.ind.left}"` : ""}${o.ind.hanging !== undefined ? ` w:hanging="${o.ind.hanging}"` : ""}${o.ind.firstLine !== undefined ? ` w:firstLine="${o.ind.firstLine}"` : ""}/>`
    : "";
  const sp = o.spacing
    ? `<w:spacing${o.spacing.before !== undefined ? ` w:before="${o.spacing.before}"` : ""}${o.spacing.after !== undefined ? ` w:after="${o.spacing.after}"` : ""}${o.spacing.line !== undefined ? ` w:line="${o.spacing.line}" w:lineRule="auto"` : ""}/>`
    : "";
  const ppr = [o.style ? `<w:pStyle w:val="${o.style}"/>` : "", o.pageBreak ? "<w:pageBreakBefore/>" : "", sp, ind, o.align ? `<w:jc w:val="${o.align}"/>` : ""].join("");
  return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}${runs}</w:p>`;
};

function styles(norm: CitationStyle) {
  const L = LAYOUT[norm];
  const jc = L.justify ? "both" : "left";
  // ABNT: títulos das secções primárias em negrito e maiúsculas; APA: nível 1 centrado a negrito, nível 2 à esquerda a negrito.
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="pt-PT"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="${line(L.line)}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:jc w:val="${jc}"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="${line(L.line)}"/><w:jc w:val="${norm === "abnt" ? "left" : "center"}"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="${line(L.line)}" w:after="${line(L.line)}"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TituloSemNumero"><w:name w:val="Título sem número"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="${line(L.line)}"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TOC1"><w:name w:val="toc 1"/><w:basedOn w:val="Normal"/><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9061"/></w:tabs><w:jc w:val="left"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TOC2"><w:name w:val="toc 2"/><w:basedOn w:val="Normal"/><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9061"/></w:tabs><w:ind w:left="0"/><w:jc w:val="left"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Header"><w:name w:val="header"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="right"/><w:spacing w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/></w:rPr></w:style>
</w:styles>`;
}

const PAGE_HEADER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:pStyle w:val="Header"/><w:jc w:val="right"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:hdr>`;

function renderNodes(norm: CitationStyle, nodes: DocNode[]): string {
  const L = LAYOUT[norm];
  const out: string[] = [];
  let breakNext = false;
  const take = () => {
    const b = breakNext;
    breakNext = false;
    return b;
  };
  for (const n of nodes) {
    switch (n.type) {
      case "break":
        breakNext = true;
        break;
      case "center":
        out.push(para(run(n.text, { b: n.bold }), { align: "center", pageBreak: take(), spacing: n.gap ? { before: n.gap * line(L.line) } : undefined }));
        break;
      case "nature":
        // Folha de rosto: natureza do trabalho recuada a meio da página, espaço simples (NBR 14724).
        out.push(para(run(n.text), { align: "both", ind: { left: cm(8) }, spacing: { line: 240, before: (n.gap ?? 0) * line(L.line) }, pageBreak: take() }));
        break;
      case "heading": {
        const pb = take() || n.pageBreak;
        if (n.toc) out.push(para(run(n.text), { style: n.level === 1 ? "Heading1" : "Heading2", pageBreak: pb, align: n.align === "center" ? "center" : undefined }));
        else if (n.level === 1) out.push(para(run(n.text), { style: "TituloSemNumero", pageBreak: pb, align: n.align }));
        else out.push(para(run(n.text, { b: true }), { style: norm === "apa" ? "Heading2" : undefined, pageBreak: pb, align: "left", spacing: { before: line(L.line), after: line(L.line) } }));
        break;
      }
      case "para":
        out.push(para(run(n.text), { pageBreak: take(), align: n.align, ind: n.indent ? { firstLine: cm(L.indentCm) } : undefined }));
        break;
      case "li":
        out.push(para(run(`• ${n.text}`), { pageBreak: take(), ind: { left: cm(1.25), hanging: cm(0.5) } }));
        break;
      case "quote":
        // ABNT: recuo de 4 cm, letra menor, espaço simples. APA: bloco recuado 1,27 cm.
        out.push(
          para(run(n.text, { size: L.quoteSmall ? 20 : undefined }), {
            pageBreak: take(),
            align: L.justify ? "both" : "left",
            ind: { left: cm(L.quoteIndentCm) },
            spacing: { line: L.quoteSmall ? 240 : line(L.line), before: L.quoteSmall ? 240 : 0, after: L.quoteSmall ? 240 : 0 },
          })
        );
        break;
      case "ref":
        out.push(
          para(n.parts.map((p) => run(p.t, { i: p.i, b: p.b })).join(""), {
            pageBreak: take(),
            align: "left",
            ind: L.refHanging ? { left: cm(1.27), hanging: cm(1.27) } : undefined,
            spacing: { line: line(L.refLine), after: L.refHanging ? 0 : 240 },
          })
        );
        break;
      case "toc":
        // Campo de sumário do Word: ao abrir, o Word pergunta se quer atualizar e preenche as páginas.
        out.push(
          `<w:p><w:pPr><w:pStyle w:val="TOC1"/></w:pPr><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r></w:p>` +
            n.entries.map((e) => para(run(e.text), { style: e.level === 1 ? "TOC1" : "TOC2" })).join("") +
            `<w:p><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`
        );
        break;
    }
  }
  return out.join("");
}

export type DocxInput = { norm: CitationStyle; cover: Cover; sections: { title: string; content: string }[]; references: Part[][] };

export function buildDocx(input: DocxInput): Uint8Array {
  const { norm } = input;
  const L = LAYOUT[norm];
  const nodes = buildDocument(norm, input.cover, input.sections, input.references);
  const m = L.marginsCm;
  // ABNT: a capa não mostra número; APA: número em todas as páginas, no canto superior direito.
  const sectPr = `<w:sectPr><w:headerReference w:type="default" r:id="rId3"/>${norm === "abnt" ? '<w:headerReference w:type="first" r:id="rId4"/><w:titlePg/>' : ""}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${cm(m.top)}" w:right="${cm(m.right)}" w:bottom="${cm(m.bottom)}" w:left="${cm(m.left)}" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>`;
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${renderNodes(norm, nodes)}${sectPr}</w:body></w:document>`;

  const enc = new TextEncoder();
  const ct = "application/vnd.openxmlformats-officedocument.wordprocessingml";
  return zipStore([
    {
      name: "[Content_Types].xml",
      data: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${ct}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${ct}.styles+xml"/><Override PartName="/word/settings.xml" ContentType="${ct}.settings+xml"/><Override PartName="/word/header1.xml" ContentType="${ct}.header+xml"/><Override PartName="/word/header2.xml" ContentType="${ct}.header+xml"/></Types>`),
    },
    {
      name: "_rels/.rels",
      data: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    },
    {
      name: "word/_rels/document.xml.rels",
      data: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/></Relationships>`),
    },
    { name: "word/document.xml", data: enc.encode(document) },
    { name: "word/styles.xml", data: enc.encode(styles(norm)) },
    {
      name: "word/settings.xml",
      // updateFields: o Word atualiza o sumário (páginas) ao abrir o documento.
      data: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${norm === "abnt" ? '<w:updateFields w:val="true"/>' : ""}<w:defaultTabStop w:val="709"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`),
    },
    { name: "word/header1.xml", data: enc.encode(PAGE_HEADER) },
    { name: "word/header2.xml", data: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p/></w:hdr>`) },
  ]);
}

/** Nome de ficheiro seguro: "Uso da IA no ensino" → "uso-da-ia-no-ensino". */
export function fileSlug(title: string): string {
  return (
    title
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "trabalho"
  );
}
