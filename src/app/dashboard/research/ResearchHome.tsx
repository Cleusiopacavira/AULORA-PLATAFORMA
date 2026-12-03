"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { STYLE_LABEL, type CitationStyle } from "@/lib/research/citations";
import { KIND_LABEL, RESEARCH_STATUS, type ProjectKind, type ResearchStatus } from "@/lib/research/structure";
import { createResearchProject } from "./actions";

export type ProjectSummary = { id: string; title: string; kind: ProjectKind; status: ResearchStatus; citation_style: CitationStyle; subject_id: string | null; due_date: string | null; updated_at: string };

export function ResearchHome({
  projects,
  subjects,
  sourceCount,
  available,
  preview,
}: {
  projects: ProjectSummary[];
  subjects: { id: string; name: string }[];
  sourceCount: number;
  available: boolean;
  preview: boolean;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const canWrite = available && !preview;
  const subjectName = (id: string | null) => subjects.find((s) => s.id === id)?.name;

  function create(form: FormData) {
    setError(null);
    start(async () => {
      const res = await createResearchProject({
        title: String(form.get("title") ?? ""),
        kind: String(form.get("kind") ?? "trabalho"),
        style: String(form.get("style") ?? "apa"),
        subjectId: String(form.get("subject") ?? "") || null,
      });
      if (!res.ok) setError(res.error);
      else router.push(`/dashboard/research/${res.id}`);
    });
  }

  const input = "mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-noite";
  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-noite px-6 py-8 text-white md:px-10">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-eletrico-claro">
          <Icon name="microscope" size={22} />
        </span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-eletrico-claro">AULORA Research</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">O teu centro de investigação</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
          Organiza o trabalho do problema às referências, escreve por capítulos e pede orientação à Research AI — que não inventa fontes nem escreve por ti.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {canWrite && (
            <button onClick={() => setCreating((v) => !v)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90">
              <Icon name="plus" size={15} /> Novo trabalho
            </button>
          )}
          <Link href="/dashboard/research/sources" className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/15">
            <Icon name="book" size={15} /> Biblioteca de fontes · {sourceCount}
          </Link>
        </div>
      </section>

      {!available && !preview && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" /> O Research ainda não está disponível: falta preparar o módulo na base de dados (SQL 17).
        </p>
      )}
      {preview && <p className="rounded-xl bg-nevoa px-4 py-3 text-sm text-slate-600">Modo de pré-visualização: os trabalhos não são gravados.</p>}

      {creating && (
        <form action={create} className="grid gap-3 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-500 sm:col-span-2">
            Título (provisório)
            <input name="title" required maxLength={200} className={input} placeholder="Ex.: O uso de telemóveis no estudo em Luanda" />
          </label>
          <label className="text-xs font-medium text-slate-500">
            Tipo
            <select name="kind" defaultValue="trabalho" className={input}>
              {(Object.keys(KIND_LABEL) as ProjectKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-500">
            Norma
            <select name="style" defaultValue="abnt" className={input}>
              {(Object.keys(STYLE_LABEL) as CitationStyle[]).map((s) => (
                <option key={s} value={s}>
                  {STYLE_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-500 sm:col-span-2">
            Disciplina
            <select name="subject" defaultValue="" className={input}>
              <option value="">Nenhuma</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-slate-500 sm:col-span-2">Os capítulos são criados com a estrutura habitual deste tipo de trabalho. Podes renomear, reordenar e apagar depois.</p>
          {error && <p className="text-sm text-rose-600 sm:col-span-2">{error}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button disabled={pending} className="h-10 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800 disabled:opacity-60">
              {pending ? "A criar…" : "Criar trabalho"}
            </button>
            <button type="button" onClick={() => setCreating(false)} className="h-10 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              Cancelar
            </button>
          </div>
        </form>
      )}

      <section>
        <h2 className="mb-3 text-base font-semibold">Os teus trabalhos</h2>
        {projects.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200/80">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-nevoa text-noite">
              <Icon name="microscope" size={22} />
            </span>
            <p className="mt-4 text-sm font-semibold">Ainda não tens trabalhos de investigação.</p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">Começa por criar um trabalho: definimos contigo o problema, a pergunta e os objetivos.</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/dashboard/research/${p.id}`} className="group block h-full rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 transition hover:ring-eletrico/40">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-semibold group-hover:text-eletrico">{p.title}</h3>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${RESEARCH_STATUS[p.status].cls}`}>{RESEARCH_STATUS[p.status].label}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {KIND_LABEL[p.kind]} · {STYLE_LABEL[p.citation_style]}
                    {subjectName(p.subject_id) && ` · ${subjectName(p.subject_id)}`}
                  </p>
                  {p.due_date && (
                    <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-600">
                      <Icon name="calendar" size={12} /> Entrega {new Date(`${p.due_date}T12:00:00`).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" })}
                    </p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
