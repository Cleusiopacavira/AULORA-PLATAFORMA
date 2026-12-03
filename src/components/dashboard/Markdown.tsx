import type { ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

/**
 * Renderizador de Markdown simples e seguro (gera elementos React; o único HTML inserido é o
 * gerado pelo KaTeX a partir do texto, com trust: false).
 * Suporta: títulos, listas, listas numeradas, tabelas, separadores, blocos de código, `código`,
 * **negrito**, _itálico_ e matemática: $…$ ou \(…\) na linha, $$…$$ ou \[…\] em bloco.
 */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Bloco de código
    if (line.trimStart().startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith("```")) code.push(lines[i++]);
      i++;
      blocks.push(
        <pre key={key++} className="relative overflow-x-auto rounded-xl bg-tinta p-4 text-[13px] leading-6 text-slate-100">
          <code>{code.join("\n")}</code>
        </pre>
      );
      continue;
    }

    // Matemática em bloco: $$ … $$ ou \[ … \] (numa ou em várias linhas).
    const mathBlock = readMathBlock(lines, i);
    if (mathBlock) {
      const html = renderMath(mathBlock.expr, true);
      blocks.push(
        html ? (
          <div key={key++} className="relative overflow-x-auto whitespace-normal py-1" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre key={key++} className="relative overflow-x-auto rounded-xl bg-slate-50 p-3 text-[13px]">
            {mathBlock.expr}
          </pre>
        )
      );
      i = mathBlock.next;
      continue;
    }

    // Títulos
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      blocks.push(
        <p key={key++} className={`font-display font-semibold text-noite ${level <= 2 ? "text-base" : "text-[15px]"} mt-1`}>
          {inline(heading[2])}
        </p>
      );
      i++;
      continue;
    }

    // Separador
    if (HR.test(line)) {
      blocks.push(<hr key={key++} className="border-slate-200" />);
      i++;
      continue;
    }

    // Tabela (linha de cabeçalho + linha |---|---|)
    if (isTableRow(line) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const header = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={key++} className="relative overflow-x-auto rounded-xl ring-1 ring-slate-200">
          <table className="w-full whitespace-normal text-left text-sm">
            <thead className="bg-slate-50 text-noite">
              <tr>
                {header.map((h, j) => (
                  <th key={j} scope="col" className="px-3 py-2 font-semibold">
                    {inline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, r) => (
                <tr key={r}>
                  {header.map((_, j) => (
                    <td key={j} className="px-3 py-2 align-top">
                      {inline(row[j] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Listas
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ""));
        i++;
      }
      const Tag = ordered ? "ol" : "ul";
      blocks.push(
        <Tag key={key++} className={`space-y-1 pl-5 ${ordered ? "list-decimal" : "list-disc"} marker:text-slate-400`}>
          {items.map((item, j) => (
            <li key={j}>{inline(item)}</li>
          ))}
        </Tag>
      );
      continue;
    }

    // Linha em branco
    if (!line.trim()) {
      i++;
      continue;
    }

    // Parágrafo (junta linhas seguidas). Consome sempre a linha atual para nunca ficar preso
    // (ex.: "| a | b |" ainda sem a linha |---| durante o streaming).
    const para: string[] = [lines[i++]];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) &&
      !lines[i].trimStart().startsWith("```") &&
      !HR.test(lines[i]) &&
      !isTableRow(lines[i]) &&
      !readMathBlock(lines, i)
    ) {
      para.push(lines[i++]);
    }
    blocks.push(<p key={key++}>{inline(para.join("\n"))}</p>);
  }

  return <div className="space-y-3 whitespace-pre-wrap break-words">{blocks}</div>;
}

const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
/* ---------- Matemática (KaTeX) ---------- */

const mathCache = new Map<string, string>();

/** HTML do KaTeX para uma fórmula (com cache); null se não for possível. */
function renderMath(expr: string, display: boolean): string | null {
  const source = expr.trim();
  if (!source) return null;
  const cacheKey = `${display ? "D" : "I"}:${source}`;
  let html = mathCache.get(cacheKey);
  if (html === undefined) {
    try {
      html = katex.renderToString(source, {
        displayMode: display,
        throwOnError: false,
        trust: false,
        strict: "ignore",
        maxSize: 20,
        maxExpand: 500,
      });
    } catch {
      html = "";
    }
    if (mathCache.size > 500) mathCache.clear();
    mathCache.set(cacheKey, html);
  }
  return html || null;
}

const MATH_DELIMS: [string, string][] = [
  ["$$", "$$"],
  ["\\[", "\\]"],
];

/**
 * Lê um bloco de matemática a começar na linha i. Devolve null se a linha não abre um bloco
 * ou se o bloco ainda não fechou (ex.: durante o streaming) — nesse caso fica como texto.
 */
function readMathBlock(lines: string[], i: number): { expr: string; next: number } | null {
  const first = lines[i].trim();
  for (const [open, close] of MATH_DELIMS) {
    if (!first.startsWith(open)) continue;
    const rest = first.slice(open.length);
    // Tudo na mesma linha: $$ x^2 $$
    if (rest.trimEnd().endsWith(close) && rest.trim().length > close.length) {
      return { expr: rest.trimEnd().slice(0, -close.length), next: i + 1 };
    }
    if (rest.includes(close)) return null; // "$$a$$ e mais texto" → tratado dentro da linha
    const body = [rest];
    for (let j = i + 1; j < lines.length && j < i + 40; j++) {
      const t = lines[j].trim();
      if (t.endsWith(close)) {
        body.push(t.slice(0, -close.length));
        return { expr: body.join("\n"), next: j + 1 };
      }
      body.push(lines[j]);
    }
    return null;
  }
  return null;
}

const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function isTableRow(line: string) {
  const t = line.trim();
  return t.startsWith("|") && t.length > 1;
}

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`\n]+`|\$\$[^$\n]+?\$\$|\\\([^\n]+?\\\)|\$(?![\s$])[^$\n]+?(?<!\s)\$|\*\*[^*\n]+\*\*|__[^_\n]+__|(?<![\w*])\*[^*\n]+\*(?!\w)|(?<!\w)_[^_\n]+_(?!\w))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const math = t.startsWith("$$") || t.startsWith("\\(") ? t.slice(2, -2) : t.startsWith("$") ? t.slice(1, -1) : null;
    const mathHtml = math !== null ? renderMath(math, false) : null;
    if (mathHtml) {
      out.push(<span key={k++} className="whitespace-normal" dangerouslySetInnerHTML={{ __html: mathHtml }} />);
    } else if (math !== null) {
      out.push(t);
    } else if (t.startsWith("`")) {
      out.push(
        <code key={k++} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.9em] text-noite">
          {t.slice(1, -1)}
        </code>
      );
    } else if (t.startsWith("**") || t.startsWith("__")) {
      out.push(
        <strong key={k++} className="font-semibold text-noite">
          {t.slice(2, -2)}
        </strong>
      );
    } else {
      out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
