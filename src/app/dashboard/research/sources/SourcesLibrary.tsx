"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { SOURCE_TYPE_LABEL, STYLE_LABEL, formatReference, type CitationStyle } from "@/lib/research/citations";
import { deleteSource } from "../actions";
import { SourceForm, type SourceData } from "../SourceForm";

export function SourcesLibrary({
  sources,
  materials,
  available,
  preview,
}: {
  sources: SourceData[];
  materials: { id: string; name: string }[];
  available: boolean;
  preview: boolean;
}) {
  const [editing, setEditing] = useState<SourceData | "new" | null>(null);
  const [style, setStyle] = useState<CitationStyle>("abnt");
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const canWrite = available && !preview;
  const term = q.trim().toLocaleLowerCase("pt");
  const shown = term
    ? sources.filter((s) => `${s.title} ${s.authors.map((a) => a.family).join(" ")} ${s.year ?? ""}`.toLocaleLowerCase("pt").includes(term))
    : sources;
  const materialName = (id: string | null) => materials.find((m) => m.id === id)?.name;

  function remove(s: SourceData) {
    if (!window.confirm(`Apagar a fonte «${s.title}»? Sai também dos trabalhos onde está associada.`)) return;
    start(async () => {
      const res = await deleteSource(s.id);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/dashboard/research" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-eletrico">
            <Icon name="chevronLeft" size={14} /> AULORA Research
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Biblioteca de fontes</h1>
          <p className="mt-1 text-sm text-slate-500">Livros, artigos, teses, websites e relatórios, com os metadados certos. As referências saem só destes dados.</p>
        </div>
        {canWrite && editing === null && (
          <button onClick={() => setEditing("new")} className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90">
            <Icon name="plus" size={15} /> Nova fonte
          </button>
        )}
      </header>

      {!available && !preview && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" /> A biblioteca ainda não está disponível: falta preparar o Research na base de dados (SQL 17).
        </p>
      )}
      {preview && <p className="rounded-xl bg-nevoa px-4 py-3 text-sm text-slate-600">Modo de pré-visualização: as fontes não são gravadas.</p>}

      {editing !== null && <SourceForm initial={editing === "new" ? null : editing} style={style} materials={materials} onDone={() => setEditing(null)} />}
      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar por título, autor ou ano" className="h-10 min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
        <div className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200">
          {(Object.keys(STYLE_LABEL) as CitationStyle[]).map((s) => (
            <button key={s} onClick={() => setStyle(s)} className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${style === s ? "bg-noite text-white" : "text-slate-500 hover:bg-slate-50"}`}>
              {STYLE_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200/80">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-nevoa text-noite">
            <Icon name="book" size={22} />
          </span>
          <p className="mt-4 text-sm font-semibold">{sources.length ? "Nenhuma fonte encontrada." : "Ainda não tens fontes."}</p>
          <p className="mt-1 max-w-sm text-sm text-slate-500">Regista cada livro ou artigo uma vez e usa-o em vários trabalhos.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {shown.map((s) => {
            const ref = formatReference(s, style);
            return (
              <li key={s.id} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80">
                <div className="flex items-start justify-between gap-3">
                  <span className="rounded-full bg-nevoa px-2 py-0.5 text-[11px] font-semibold text-noite">{SOURCE_TYPE_LABEL[s.type]}</span>
                  {canWrite && (
                    <div className="flex shrink-0 gap-1">
                      <button onClick={() => setEditing(s)} aria-label={`Editar ${s.title}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-50 hover:text-noite">
                        <Icon name="pencil" size={15} />
                      </button>
                      <button onClick={() => remove(s)} disabled={pending} aria-label={`Apagar ${s.title}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  )}
                </div>
                <p className="mt-2 text-sm leading-6">{ref.parts.map((p, k) => (p.b ? <strong key={k}>{p.t}</strong> : p.i ? <em key={k}>{p.t}</em> : <span key={k}>{p.t}</span>))}</p>
                {ref.missing.length > 0 && <p className="mt-1 text-xs text-amber-700">Falta: {ref.missing.join(", ")}</p>}
                {(s.material_id || s.notes) && (
                  <p className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                    {materialName(s.material_id) && (
                      <Link href="/dashboard/mochila" className="inline-flex items-center gap-1 hover:text-eletrico">
                        <Icon name="folder" size={12} /> {materialName(s.material_id)}
                      </Link>
                    )}
                    {s.notes && <span className="line-clamp-1">Nota: {s.notes}</span>}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
