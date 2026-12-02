"use client";

import { useState, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
import { SOURCE_TYPE_LABEL, STYLE_LABEL, authorsToText, formatReference, parseAuthors, type CitationStyle, type Source, type SourceType } from "@/lib/research/citations";
import { saveSource } from "./actions";

export type SourceData = Source & { id: string; notes: string | null; material_id: string | null };

type Field = "publisher" | "city" | "edition" | "journal" | "volume" | "issue" | "pages" | "doi" | "url" | "accessed" | "institution" | "number";
const FIELDS: Record<SourceType, Field[]> = {
  livro: ["publisher", "city", "edition", "doi", "url", "accessed"],
  artigo: ["journal", "volume", "issue", "pages", "doi", "url", "accessed"],
  tese: ["institution", "city", "url", "accessed"],
  website: ["publisher", "url", "accessed"],
  relatorio: ["publisher", "institution", "city", "number", "url", "accessed"],
};
const LABEL: Record<Field, string> = {
  publisher: "Editora / entidade",
  city: "Cidade",
  edition: "Edição (n.º)",
  journal: "Revista",
  volume: "Volume",
  issue: "Número",
  pages: "Páginas (ex.: 10-25)",
  doi: "DOI",
  url: "Endereço (URL)",
  accessed: "Data de acesso",
  institution: "Instituição",
  number: "N.º do relatório",
};

const Preview = ({ src, style }: { src: Source; style: CitationStyle }) => {
  const ref = formatReference(src, style);
  return (
    <div className="rounded-xl bg-nevoa p-3 text-sm">
      <p className="text-xs font-semibold text-slate-500">Pré-visualização · {STYLE_LABEL[style]}</p>
      <p className="mt-1 leading-6 text-noite">
        {ref.parts.map((p, i) => (p.b ? <strong key={i}>{p.t}</strong> : p.i ? <em key={i}>{p.t}</em> : <span key={i}>{p.t}</span>))}
      </p>
      {ref.missing.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700">
          <Icon name="alert" size={13} className="mt-0.5 shrink-0" /> Falta: {ref.missing.join(", ")}. A referência não fica completa — não inventamos dados.
        </p>
      )}
    </div>
  );
};

export function SourceForm({
  initial,
  style = "abnt",
  materials,
  projectId,
  onDone,
}: {
  initial?: SourceData | null;
  style?: CitationStyle;
  materials: { id: string; name: string }[];
  projectId?: string | null;
  onDone: () => void;
}) {
  const [type, setType] = useState<SourceType>(initial?.type ?? "livro");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [authors, setAuthors] = useState(initial ? authorsToText(initial.authors) : "");
  const [year, setYear] = useState(initial?.year ? String(initial.year) : "");
  const [degree, setDegree] = useState(initial?.degree ?? "");
  const [vals, setVals] = useState<Partial<Record<Field, string>>>(() =>
    Object.fromEntries((Object.keys(LABEL) as Field[]).map((f) => [f, (initial?.[f] as string | null | undefined) ?? ""]))
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [materialId, setMaterialId] = useState(initial?.material_id ?? "");
  const [previewStyle, setPreviewStyle] = useState<CitationStyle>(style);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const yearNum = /^\d{4}$/.test(year) ? Number(year) : null;
  const src: Source = { type, title, authors: parseAuthors(authors), year: yearNum, degree: degree || null, ...vals };

  function save() {
    setError(null);
    start(async () => {
      const res = await saveSource(
        { id: initial?.id ?? null, type, title, authors: parseAuthors(authors), year: year.trim() || null, degree: degree || undefined, notes, materialId: materialId || null, ...vals },
        initial ? null : (projectId ?? null)
      );
      if (!res.ok) setError(res.error);
      else onDone();
    });
  }

  const input = "mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-noite";
  return (
    <div className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de fonte">
        {(Object.keys(SOURCE_TYPE_LABEL) as SourceType[]).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            onClick={() => setType(t)}
            className={`h-9 rounded-xl px-3 text-sm font-semibold ${type === t ? "bg-noite text-white" : "bg-nevoa text-noite hover:bg-slate-200"}`}
          >
            {SOURCE_TYPE_LABEL[t]}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-6">
        <label className="text-xs font-medium text-slate-500 sm:col-span-6">
          Título *
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} className={input} />
        </label>
        <label className="text-xs font-medium text-slate-500 sm:col-span-4">
          Autores — «Apelido, Nomes», separados por ponto e vírgula. Entidades sem vírgula.
          <input value={authors} onChange={(e) => setAuthors(e.target.value)} placeholder="Silva, João Manuel; Banco Nacional de Angola" className={input} />
        </label>
        <label className="text-xs font-medium text-slate-500 sm:col-span-2">
          Ano
          <input value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" className={input} />
        </label>
        {type === "tese" && (
          <label className="text-xs font-medium text-slate-500 sm:col-span-3">
            Grau
            <select value={degree} onChange={(e) => setDegree(e.target.value)} className={input}>
              <option value="">—</option>
              <option value="licenciatura">Licenciatura (TFC)</option>
              <option value="mestrado">Mestrado</option>
              <option value="doutoramento">Doutoramento</option>
            </select>
          </label>
        )}
        {FIELDS[type].map((f) => (
          <label key={f} className={`text-xs font-medium text-slate-500 ${f === "url" || f === "journal" || f === "publisher" || f === "institution" ? "sm:col-span-3" : "sm:col-span-2"}`}>
            {LABEL[f]}
            <input
              type={f === "accessed" ? "date" : f === "url" ? "url" : "text"}
              value={vals[f] ?? ""}
              onChange={(e) => setVals({ ...vals, [f]: e.target.value })}
              className={input}
            />
          </label>
        ))}
        {materials.length > 0 && (
          <label className="text-xs font-medium text-slate-500 sm:col-span-3">
            Ficheiro na Mochila (opcional)
            <select value={materialId} onChange={(e) => setMaterialId(e.target.value)} className={input}>
              <option value="">Nenhum</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs font-medium text-slate-500 sm:col-span-6">
          Notas de leitura (só para ti)
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={3000} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-noite" />
        </label>
      </div>

      <div className="flex justify-end gap-1">
        {(Object.keys(STYLE_LABEL) as CitationStyle[]).map((s) => (
          <button key={s} type="button" onClick={() => setPreviewStyle(s)} className={`rounded-lg px-2 py-1 text-xs font-semibold ${previewStyle === s ? "bg-noite text-white" : "text-slate-500 hover:bg-slate-100"}`}>
            {STYLE_LABEL[s]}
          </button>
        ))}
      </div>
      <Preview src={src} style={previewStyle} />

      {error && <p className="text-sm text-rose-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={pending || !title.trim()} className="h-10 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800 disabled:opacity-60">
          {pending ? "A guardar…" : initial ? "Guardar alterações" : projectId ? "Guardar e associar ao trabalho" : "Guardar fonte"}
        </button>
        <button type="button" onClick={onDone} className="h-10 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">
          Cancelar
        </button>
      </div>
    </div>
  );
}
