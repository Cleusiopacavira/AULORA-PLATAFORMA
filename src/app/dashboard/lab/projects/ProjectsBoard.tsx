"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { deleteLabProject, saveLabProject } from "../actions";

type Tech = "web" | "javascript" | "python" | "sql" | "logic" | "algorithms";
type Status = "rascunho" | "em_curso" | "concluido";
export type ProjectCard = { id: string; title: string; description: string | null; tech: Tech; status: Status; subject_id: string | null; updated_at: string };

const TECH: Record<Tech, string> = { web: "Web (HTML/CSS/JS)", javascript: "JavaScript", python: "Python", sql: "SQL", logic: "Lógica digital", algorithms: "Algoritmos" };
const STATUS: Record<Status, { label: string; cls: string }> = {
  rascunho: { label: "Rascunho", cls: "bg-slate-100 text-slate-600" },
  em_curso: { label: "Em curso", cls: "bg-amber-50 text-amber-700" },
  concluido: { label: "Concluído", cls: "bg-emerald-50 text-emerald-700" },
};
const CODE_TECH: Tech[] = ["web", "javascript", "python"];

export function ProjectsBoard({
  projects,
  subjects,
  available,
  preview,
}: {
  projects: ProjectCard[];
  subjects: { id: string; name: string; color: string | null }[];
  available: boolean;
  preview: boolean;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const subjectName = (id: string | null) => subjects.find((s) => s.id === id)?.name;
  const shown = filter ? projects.filter((p) => (filter === "none" ? !p.subject_id : p.subject_id === filter)) : projects;
  const canWrite = available && !preview;

  function create(form: FormData) {
    setError(null);
    start(async () => {
      const res = await saveLabProject({
        title: String(form.get("title") ?? ""),
        description: String(form.get("description") ?? ""),
        tech: String(form.get("tech") ?? "web"),
        status: "rascunho",
        subjectId: String(form.get("subject") ?? "") || null,
      });
      if (!res.ok) return setError(res.error);
      setCreating(false);
      const tech = String(form.get("tech"));
      if (CODE_TECH.includes(tech as Tech)) router.push(`/dashboard/lab/programming?p=${res.id}`);
    });
  }

  function setStatus(p: ProjectCard, status: Status) {
    start(async () => {
      const res = await saveLabProject({ id: p.id, title: p.title, description: p.description, tech: p.tech, status, subjectId: p.subject_id });
      if (!res.ok) setError(res.error);
    });
  }

  function remove(p: ProjectCard) {
    if (!window.confirm(`Apagar o projeto «${p.title}»? Esta ação não se pode desfazer.`)) return;
    start(async () => {
      const res = await deleteLabProject(p.id);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/dashboard/lab" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-eletrico">
            <Icon name="chevronLeft" size={14} /> AULORA Lab
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Projetos</h1>
          <p className="mt-1 text-sm text-slate-500">Os teus projetos por tecnologia e disciplina. O código fica guardado como texto e só corre no teu browser.</p>
        </div>
        {canWrite && (
          <button onClick={() => setCreating((v) => !v)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90">
            <Icon name="plus" size={15} /> Novo projeto
          </button>
        )}
      </header>

      {!available && !preview && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" /> Os projetos ainda não estão disponíveis: falta preparar o Lab na base de dados (SQL 16).
        </p>
      )}
      {preview && <p className="rounded-xl bg-nevoa px-4 py-3 text-sm text-slate-600">Modo de pré-visualização: os projetos não são gravados.</p>}

      {creating && (
        <form action={create} className="grid gap-3 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-500 sm:col-span-2">
            Nome
            <input name="title" required maxLength={120} className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-noite" placeholder="Ex.: Calculadora de médias" />
          </label>
          <label className="text-xs font-medium text-slate-500">
            Tecnologia
            <select name="tech" defaultValue="web" className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-noite">
              {(Object.keys(TECH) as Tech[]).map((t) => (
                <option key={t} value={t}>
                  {TECH[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-500">
            Disciplina
            <select name="subject" defaultValue="" className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-noite">
              <option value="">Nenhuma</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-500 sm:col-span-2">
            Descrição (opcional)
            <textarea name="description" maxLength={600} rows={2} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-noite" />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button disabled={pending} className="h-10 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800 disabled:opacity-60">
              {pending ? "A criar…" : "Criar"}
            </button>
            <button type="button" onClick={() => setCreating(false)} className="h-10 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              Cancelar
            </button>
          </div>
        </form>
      )}

      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {projects.length > 0 && subjects.length > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">Disciplina</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="">Todas</option>
            <option value="none">Sem disciplina</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {shown.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200/80">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-nevoa text-noite">
            <Icon name="folder" size={22} />
          </span>
          <p className="mt-4 text-sm font-semibold">Ainda não tens projetos{filter ? " nesta disciplina" : ""}.</p>
          <p className="mt-1 max-w-sm text-sm text-slate-500">Cria um projeto aqui ou, no Programming Lab, carrega em «Guardar como projeto».</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {shown.map((p) => (
            <li key={p.id} className="flex flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold">{p.title}</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {TECH[p.tech]}
                    {subjectName(p.subject_id) && ` · ${subjectName(p.subject_id)}`}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
              </div>
              {p.description && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{p.description}</p>}
              <p className="mt-2 text-xs text-slate-400">Atualizado {new Date(p.updated_at).toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric" })}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {CODE_TECH.includes(p.tech) ? (
                  <Link href={`/dashboard/lab/programming?p=${p.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-nevoa px-3 text-sm font-semibold text-noite hover:bg-slate-200">
                    <Icon name="code" size={14} /> Abrir no editor
                  </Link>
                ) : (
                  <Link
                    href={p.tech === "logic" ? "/dashboard/lab/logic" : p.tech === "algorithms" ? "/dashboard/lab/algorithms" : "/dashboard/lab"}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-nevoa px-3 text-sm font-semibold text-noite hover:bg-slate-200"
                  >
                    <Icon name="arrowRight" size={14} /> Ir para o laboratório
                  </Link>
                )}
                {canWrite && (
                  <>
                    <select
                      value={p.status}
                      disabled={pending}
                      onChange={(e) => setStatus(p, e.target.value as Status)}
                      aria-label={`Estado de ${p.title}`}
                      className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-sm"
                    >
                      {(Object.keys(STATUS) as Status[]).map((s) => (
                        <option key={s} value={s}>
                          {STATUS[s].label}
                        </option>
                      ))}
                    </select>
                    <button onClick={() => remove(p)} disabled={pending} aria-label={`Apagar ${p.title}`} className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                      <Icon name="trash" size={15} />
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
