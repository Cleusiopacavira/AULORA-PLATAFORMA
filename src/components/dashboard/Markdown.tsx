import type { ReactNode } from "react";

/**
 * Renderizador de Markdown simples e seguro (gera elementos React; nunca insere HTML).
 * Suporta: títulos, listas, listas numeradas, tabelas, separadores, blocos de código, `código`, **negrito**, _itálico_.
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
        <pre key={key++} className="overflow-x-auto rounded-xl bg-tinta p-4 text-[13px] leading-6 text-slate-100">
          <code>{code.join("\n")}</code>
        </pre>
      );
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
        <div key={key++} className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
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
      !isTableRow(lines[i])
    ) {
      para.push(lines[i++]);
    }
    blocks.push(<p key={key++}>{inline(para.join("\n"))}</p>);
  }

  return <div className="space-y-3 whitespace-pre-wrap break-words">{blocks}</div>;
}

const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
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
  const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|(?<![\w*])\*[^*\n]+\*(?!\w)|(?<!\w)_[^_\n]+_(?!\w))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("`")) {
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
