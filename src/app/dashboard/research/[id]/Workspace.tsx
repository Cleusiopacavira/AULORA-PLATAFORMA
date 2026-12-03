"use client";

import { useRef, useState, useTransition, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/dashboard/Markdown";
import { useAiStream } from "@/components/dashboard/useAiStream";
import { STYLE_FULL, STYLE_LABEL, formatReference, inTextCitation, sortForStyle, type CitationStyle } from "@/lib/research/citations";
import {
  COVER_FIELDS,
  KIND_LABEL,
  PLAN_FIELDS,
  RESEARCH_STATUS,
  parsePlanDraft,
  sectionRole,
  wordCount,
  type CoverField,
  type PlanField,
  type ProjectKind,
  type ResearchStatus,
} from "@/lib/research/structure";
import { buildDocx, fileSlug } from "@/lib/research/docx";
import { saveTask } from "@/app/dashboard/actions";
import { addSection, deleteResearchProject, deleteSection, linkSource, reorderSections, saveSection, updateResearchProject } from "../actions";
import { SourceForm, type SourceData } from "../SourceForm";

export type WorkspaceProject = {
  id: string;
  title: string;
  kind: ProjectKind;
  subject_id: string | null;
  citation_style: CitationStyle;
  status: ResearchStatus;
  due_date: string | null;
} & Record<PlanField | CoverField, string | null>;

export type WorkspaceSection = { id: string; title: string; content: string };

type Tab = "plano" | "capitulos" | "fontes" | "ai" | "exportar";
const TABS: { id: Tab; label: string }[] = [
  { id: "plano", label: "Plano" },
  { id: "capitulos", label: "Capítulos" },
  { id: "fontes", label: "Fontes" },
  { id: "ai", label: "Revisão pela AI" },
  { id: "exportar", label: "Exportar" },
];
const SAVE_DELAY = 1200;
const AI_URL = "/api/research/assist";

/** Marcações deixadas pela AI (ou pelo estudante) que ainda têm de ser completadas. */
const MARKERS = /\[(FONTE NECESSÁRIA|INSERIR[^\]]*|DEFINIR[^\]]*|VERIFICAR NA FONTE|COMPLETAR[^\]]*|NOME[^\]]*|ESCREVER[^\]]*|INSERIR RESULTADO)\]/g;
const countMarkers = (text: string) => (text.match(MARKERS) ?? []).length;

/** Lê uma resposta em streaming até ao fim (para escrever vários capítulos seguidos). */
async function readAll(res: Response): Promise<string> {
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "A AULORA AI não conseguiu responder.");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let acc = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    acc += decoder.decode(value, { stream: true });
  }
  return (acc + decoder.decode()).trim();
}

/** Limpa o rascunho da AI: tira um título repetido no início e avisos de falha. */
function cleanDraft(text: string, title: string) {
  let t = text.trim();
  const first = t.split("\n")[0].replace(/^#+\s*/, "").replace(/^\d+(\.\d+)*\s+/, "").trim().toLowerCase();
  if (first === title.trim().toLowerCase()) t = t.split("\n").slice(1).join("\n").trim();
  return t
    .replace(/\((FONTE NECESSÁRIA|VERIFICAR NA FONTE)\)/g, "[$1]") // marcações sempre entre [ ]
    .replace(/\*\*(.+?)\*\*/g, "$1") // sem negrito Markdown
    .replace(/[‐‑]/g, "-"); // hífens especiais → hífen normal
}

export function Workspace({
  project,
  sections: initialSections,
  linked,
  library,
  subjects,
  materials,
  authorName,
  preview,
}: {
  project: WorkspaceProject;
  sections: WorkspaceSection[];
  linked: SourceData[];
  library: SourceData[];
  subjects: { id: string; name: string }[];
  materials: { id: string; name: string }[];
  authorName: string;
  preview: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("plano");
  const [meta, setMeta] = useState(project);
  // Os capítulos vivem aqui para não se perderem ao trocar de separador e para exportar o texto atual.
  const [sections, setSections] = useState(initialSections);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const style = meta.citation_style;

  /* Referências por ordem alfabética (ABNT e APA). */
  const references = sortForStyle(linked.map((source) => ({ source }))).map(({ source }) => ({ source, ref: formatReference(source, style) }));

  function savePatch(patch: Parameters<typeof updateResearchProject>[1]) {
    if (preview) return;
    start(async () => {
      const res = await updateResearchProject(project.id, patch);
      setNotice(res.ok ? { ok: true, text: "Guardado." } : { ok: false, text: res.error });
    });
  }

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <Link href="/dashboard/research" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-eletrico">
          <Icon name="chevronLeft" size={14} /> AULORA Research
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">{meta.title}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {KIND_LABEL[meta.kind]} · Norma {STYLE_LABEL[style]} ·{" "}
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${RESEARCH_STATUS[meta.status].cls}`}>{RESEARCH_STATUS[meta.status].label}</span>
            </p>
          </div>
          {notice && (
            <p role="status" className={`text-sm ${notice.ok ? "text-emerald-700" : "text-rose-600"}`}>
              {notice.text}
            </p>
          )}
        </div>
        <div role="tablist" aria-label="Secções do trabalho" className="flex gap-1 relative overflow-x-auto border-b border-slate-200">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition ${tab === t.id ? "border-eletrico text-noite" : "border-transparent text-slate-500 hover:text-noite"}`}
            >
              {t.label}
              {t.id === "fontes" && linked.length > 0 && <span className="ml-1.5 rounded-full bg-nevoa px-1.5 text-[11px] text-noite">{linked.length}</span>}
            </button>
          ))}
        </div>
      </header>

      {preview && <p className="rounded-xl bg-nevoa px-4 py-3 text-sm text-slate-600">Modo de pré-visualização: trabalho de exemplo, nada é gravado e a AI está desligada.</p>}

      {tab === "plano" && (
        <PlanTab
          projectId={project.id}
          meta={meta}
          setMeta={setMeta}
          subjects={subjects}
          savePatch={savePatch}
          pending={pending}
          preview={preview}
          onNotice={(text, ok) => setNotice({ ok, text })}
          onDelete={() => {
            if (!window.confirm(`Apagar o trabalho «${meta.title}» com todos os capítulos? As fontes ficam na biblioteca.`)) return;
            start(async () => {
              const res = await deleteResearchProject(project.id);
              if (res.ok) router.push("/dashboard/research");
              else setNotice({ ok: false, text: res.error });
            });
          }}
        />
      )}
      {tab === "capitulos" && <ChaptersTab projectId={project.id} sections={sections} setSections={setSections} linked={linked} style={style} preview={preview} />}
      {tab === "fontes" && <SourcesTab projectId={project.id} references={references} library={library} linked={linked} materials={materials} style={style} preview={preview} />}
      {tab === "ai" && <AiTab projectId={project.id} sections={sections} preview={preview} />}
      {tab === "exportar" && <ExportTab project={meta} projectId={project.id} sections={sections} references={references.map((r) => r.ref)} authorName={authorName} subjects={subjects} />}
    </div>
  );
}

/* ================= Plano ================= */

function PlanTab({
  projectId,
  meta,
  setMeta,
  subjects,
  savePatch,
  pending,
  preview,
  onNotice,
  onDelete,
}: {
  projectId: string;
  meta: WorkspaceProject;
  setMeta: Dispatch<SetStateAction<WorkspaceProject>>;
  subjects: { id: string; name: string }[];
  savePatch: (p: Parameters<typeof updateResearchProject>[1]) => void;
  pending: boolean;
  preview: boolean;
  onNotice: (text: string, ok: boolean) => void;
  onDelete: () => void;
}) {
  const [taskPending, startTask] = useTransition();
  const ai = useAiStream(AI_URL);
  const draft = ai.text && !ai.busy ? parsePlanDraft(ai.text) : {};
  const draftKeys = Object.keys(draft) as PlanField[];
  const input = "mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-noite";

  function createTask() {
    if (!meta.due_date) return onNotice("Escolhe primeiro a data de entrega.", false);
    startTask(async () => {
      const res = await saveTask({
        title: `Entregar: ${meta.title}`.slice(0, 200),
        description: "Trabalho do AULORA Research.",
        subject_id: meta.subject_id,
        due_date: `${meta.due_date}T23:59:00+01:00`,
        priority: "high",
        status: "pending",
      });
      onNotice(res.ok ? "Tarefa de entrega criada em Tarefas." : res.error, res.ok);
    });
  }

  function applyDraft(onlyEmpty: boolean) {
    const patch: Partial<Record<PlanField, string>> = {};
    for (const k of draftKeys) if (!onlyEmpty || !(meta[k] ?? "").trim()) patch[k] = draft[k];
    if (!Object.keys(patch).length) return onNotice("Não havia campos vazios para preencher.", false);
    setMeta((m) => ({ ...m, ...patch }));
    savePatch(patch);
    ai.reset();
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_300px]">
      <section className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Plano de investigação</h2>
          {!preview && (
            <button
              onClick={() => void ai.run({ projectId, mode: "plano" })}
              disabled={ai.busy || !meta.title.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-eletrico px-3 text-sm font-semibold text-white hover:bg-eletrico/90 disabled:opacity-60"
            >
              <Icon name="sparkles" size={14} /> {ai.busy ? "A elaborar…" : "Elaborar o plano com a AI"}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500">Preenche pelo menos o título, o tema e as especificações; a AI elabora o resto e tu decides o que aplicar. Grava ao sair de cada campo.</p>

        {(ai.busy || ai.text || ai.error) && (
          <div className="rounded-xl border-2 border-dashed border-eletrico/30 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-eletrico">Proposta da AI para o plano</p>
            {ai.error ? <p className="mt-2 text-sm text-rose-600">{ai.error}</p> : <div className="mt-2 max-h-80 overflow-y-auto text-sm leading-6"><Markdown text={ai.text || "…"} /></div>}
            {!ai.busy && draftKeys.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => applyDraft(true)} className="h-9 rounded-xl bg-noite px-3 text-sm font-semibold text-white hover:bg-noite-800">
                  Preencher só os campos vazios
                </button>
                <button onClick={() => applyDraft(false)} className="h-9 rounded-xl bg-nevoa px-3 text-sm font-semibold text-noite hover:bg-slate-200">
                  Substituir tudo
                </button>
                <button onClick={ai.reset} className="h-9 rounded-xl px-3 text-sm text-slate-500 hover:bg-slate-50">
                  Descartar
                </button>
              </div>
            )}
          </div>
        )}

        {PLAN_FIELDS.map((f) => (
          <label key={f.key} className="block text-sm font-medium text-noite">
            {f.label}
            <span className="block text-xs font-normal text-slate-500">{f.hint}</span>
            <textarea
              value={meta[f.key] ?? ""}
              maxLength={f.max}
              rows={f.key === "question" || f.key === "theme" ? 2 : 4}
              onChange={(e) => setMeta({ ...meta, [f.key]: e.target.value })}
              onBlur={(e) => savePatch({ [f.key]: e.target.value })}
              readOnly={preview}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal leading-6"
            />
          </label>
        ))}
        <p className="text-xs text-slate-400">{pending ? "A guardar…" : "Gravação automática."}</p>
      </section>

      <aside className="space-y-4">
        <section className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
          <label className="block text-xs font-medium text-slate-500">
            Título
            <input value={meta.title} maxLength={200} onChange={(e) => setMeta({ ...meta, title: e.target.value })} onBlur={(e) => savePatch({ title: e.target.value })} readOnly={preview} className={input} />
          </label>
          <label className="block text-xs font-medium text-slate-500">
            Norma
            <select
              value={meta.citation_style}
              disabled={preview}
              onChange={(e) => {
                setMeta({ ...meta, citation_style: e.target.value as CitationStyle });
                savePatch({ style: e.target.value });
              }}
              className={input}
            >
              {(Object.keys(STYLE_LABEL) as CitationStyle[]).map((s) => (
                <option key={s} value={s}>
                  {STYLE_LABEL[s]}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[11px] font-normal text-slate-400">{STYLE_FULL[meta.citation_style]}</span>
          </label>
          <label className="block text-xs font-medium text-slate-500">
            Estado
            <select
              value={meta.status}
              disabled={preview}
              onChange={(e) => {
                setMeta({ ...meta, status: e.target.value as ResearchStatus });
                savePatch({ status: e.target.value });
              }}
              className={input}
            >
              {(Object.keys(RESEARCH_STATUS) as ResearchStatus[]).map((s) => (
                <option key={s} value={s}>
                  {RESEARCH_STATUS[s].label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-500">
            Disciplina
            <select
              value={meta.subject_id ?? ""}
              disabled={preview}
              onChange={(e) => {
                setMeta({ ...meta, subject_id: e.target.value || null });
                savePatch({ subjectId: e.target.value || null });
              }}
              className={input}
            >
              <option value="">Nenhuma</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-500">
            Data de entrega
            <input
              type="date"
              value={meta.due_date ?? ""}
              readOnly={preview}
              onChange={(e) => {
                setMeta({ ...meta, due_date: e.target.value || null });
                savePatch({ dueDate: e.target.value || null });
              }}
              className={input}
            />
          </label>
          {!preview && (
            <button onClick={createTask} disabled={taskPending} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-nevoa text-sm font-semibold text-noite hover:bg-slate-200 disabled:opacity-60">
              <Icon name="tasks" size={15} /> {taskPending ? "A criar…" : "Criar tarefa de entrega"}
            </button>
          )}
        </section>

        <section className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
          <h3 className="text-sm font-semibold">Capa e folha de rosto</h3>
          {COVER_FIELDS.map((f) => (
            <label key={f.key} className="block text-xs font-medium text-slate-500">
              {f.label}
              <input
                value={meta[f.key] ?? ""}
                maxLength={f.max}
                placeholder={f.placeholder}
                readOnly={preview}
                onChange={(e) => setMeta({ ...meta, [f.key]: e.target.value })}
                onBlur={(e) => savePatch({ [f.key]: e.target.value })}
                className={input}
              />
            </label>
          ))}
          <p className="text-[11px] text-slate-400">O que ficar vazio não aparece na capa.</p>
        </section>

        {!preview && (
          <button onClick={onDelete} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-rose-600">
            <Icon name="trash" size={14} /> Apagar trabalho
          </button>
        )}
      </aside>
    </div>
  );
}

/* ================= Capítulos ================= */

type SaveState = "idle" | "saving" | "saved" | "error";

function ChaptersTab({
  projectId,
  sections,
  setSections,
  linked,
  style,
  preview,
}: {
  projectId: string;
  sections: WorkspaceSection[];
  setSections: Dispatch<SetStateAction<WorkspaceSection[]>>;
  linked: SourceData[];
  style: CitationStyle;
  preview: boolean;
}) {
  const [selected, setSelected] = useState(sections[0]?.id ?? "");
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [bulk, setBulk] = useState<{ done: number; total: number; current: string } | null>(null);
  const [, start] = useTransition();
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const bulkCtrl = useRef<AbortController | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const ai = useAiStream(AI_URL);
  const [aiFor, setAiFor] = useState<{ id: string; mode: "escrever" | "melhorar" } | null>(null);
  const current = sections.find((s) => s.id === selected) ?? null;
  const total = sections.reduce((n, s) => n + wordCount(s.content), 0);
  const emptyWritable = sections.filter((s) => sectionRole(s.title) !== "auto" && !s.content.trim());

  function schedule(id: string, patch: { title?: string; content?: string }) {
    if (preview) return;
    setState("saving");
    const old = timers.current.get(id);
    if (old) clearTimeout(old);
    timers.current.set(
      id,
      setTimeout(async () => {
        timers.current.delete(id);
        const res = await saveSection(id, patch);
        setState(res.ok ? "saved" : "error");
        if (!res.ok) setError(res.error);
      }, SAVE_DELAY)
    );
  }

  function edit(patch: { title?: string; content?: string }) {
    if (!current) return;
    const next = { ...current, ...patch };
    setSections((all) => all.map((s) => (s.id === current.id ? next : s)));
    schedule(current.id, { title: next.title, content: next.content });
  }

  function insertCitation(i: number) {
    const ta = area.current;
    if (!ta || !current) return;
    const cite = ` ${inTextCitation(linked[i], style)}`;
    const pos = ta.selectionStart ?? current.content.length;
    const content = current.content.slice(0, pos) + cite + current.content.slice(ta.selectionEnd ?? pos);
    edit({ content });
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(pos + cite.length, pos + cite.length);
    });
  }

  function askAi(mode: "escrever" | "melhorar") {
    if (!current) return;
    if (mode === "escrever" && current.content.trim() && !window.confirm("Este capítulo já tem texto. A AI escreve uma versão nova — depois escolhes se substitui ou acrescenta. Continuar?")) return;
    setAiFor({ id: current.id, mode });
    void ai.run({ projectId, mode, sectionId: current.id, content: current.content });
  }

  function acceptDraft(how: "replace" | "append") {
    if (!aiFor) return;
    const target = sections.find((s) => s.id === aiFor.id);
    if (!target) return;
    const draft = cleanDraft(ai.text, target.title);
    const content = how === "replace" || !target.content.trim() ? draft : `${target.content.trimEnd()}\n\n${draft}`;
    setSections((all) => all.map((s) => (s.id === target.id ? { ...s, content } : s)));
    schedule(target.id, { content });
    setAiFor(null);
    ai.reset();
  }

  async function writeAllEmpty() {
    if (preview || !emptyWritable.length) return;
    if (!window.confirm(`A AI vai escrever ${emptyWritable.length} capítulo(s) vazio(s), um de cada vez, seguindo o plano, as especificações e a norma. Podes parar a qualquer momento. Continuar?`)) return;
    const ctrl = new AbortController();
    bulkCtrl.current = ctrl;
    setError(null);
    const list = [...emptyWritable];
    try {
      for (const [i, s] of list.entries()) {
        setBulk({ done: i, total: list.length, current: s.title });
        const res = await fetch(AI_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId, mode: "escrever", sectionId: s.id, content: "" }),
          signal: ctrl.signal,
        });
        const text = cleanDraft(await readAll(res), s.title);
        if (!text || text.startsWith("⚠")) throw new Error(text || "A AI não respondeu.");
        setSections((all) => all.map((x) => (x.id === s.id ? { ...x, content: text } : x)));
        // Grava já (o capítulo seguinte usa este como contexto).
        const saved = await saveSection(s.id, { content: text });
        if (!saved.ok) throw new Error(saved.error);
      }
      setState("saved");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      bulkCtrl.current = null;
      setBulk(null);
    }
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    [next[i], next[j]] = [next[j], next[i]];
    setSections(next);
    if (!preview) start(async () => void (await reorderSections(projectId, next.map((s) => s.id))));
  }

  function add() {
    if (preview) return;
    start(async () => {
      const res = await addSection(projectId, "Novo capítulo");
      if (!res.ok) return setError(res.error);
      setSections((s) => [...s, { id: res.id, title: "Novo capítulo", content: "" }]);
      setSelected(res.id);
    });
  }

  function remove(id: string) {
    const s = sections.find((x) => x.id === id);
    if (!s || !window.confirm(`Apagar o capítulo «${s.title}»${s.content.trim() ? " e o texto que tem" : ""}?`)) return;
    const rest = sections.filter((x) => x.id !== id);
    setSections(rest);
    if (selected === id) setSelected(rest[0]?.id ?? "");
    if (!preview) start(async () => void (await deleteSection(id)));
  }

  const markers = current ? countMarkers(current.content) : 0;
  const auto = current ? sectionRole(current.title) === "auto" : false;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_1fr]">
      <aside className="space-y-3">
        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200/80">
          <ol className="space-y-0.5">
            {sections.map((s, i) => (
              <li key={s.id} className={`group flex items-center gap-1 rounded-xl pr-1 ${s.id === selected ? "bg-nevoa" : "hover:bg-slate-50"}`}>
                <button onClick={() => setSelected(s.id)} className="min-w-0 flex-1 px-3 py-2 text-left">
                  <span className="block truncate text-sm font-medium">{s.title}</span>
                  <span className="block text-[11px] text-slate-400">
                    {sectionRole(s.title) === "auto" ? "gerado automaticamente" : `${wordCount(s.content)} palavras`}
                    {countMarkers(s.content) > 0 && <span className="text-amber-600"> · {countMarkers(s.content)} por completar</span>}
                  </span>
                </button>
                <button onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir ${s.title}`} className="rounded p-1 text-slate-400 opacity-0 hover:text-noite disabled:opacity-0 group-hover:opacity-100">
                  <Icon name="chevronDown" size={13} className="rotate-180" />
                </button>
                <button onClick={() => move(i, 1)} disabled={i === sections.length - 1} aria-label={`Descer ${s.title}`} className="rounded p-1 text-slate-400 opacity-0 hover:text-noite disabled:opacity-0 group-hover:opacity-100">
                  <Icon name="chevronDown" size={13} />
                </button>
              </li>
            ))}
          </ol>
          {!preview && (
            <button onClick={add} className="mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-eletrico hover:bg-nevoa">
              <Icon name="plus" size={14} /> Adicionar capítulo
            </button>
          )}
          <p className="mt-2 px-3 text-xs text-slate-400">Total: {total} palavras</p>
        </div>

        {!preview && (
          <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80">
            {bulk ? (
              <>
                <p className="text-sm font-medium">
                  A escrever {bulk.done + 1}/{bulk.total}: <span className="text-eletrico">{bulk.current}</span>
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full bg-eletrico transition-all" style={{ width: `${(bulk.done / bulk.total) * 100}%` }} />
                </div>
                <button onClick={() => bulkCtrl.current?.abort()} className="mt-2 text-xs font-medium text-slate-500 hover:text-rose-600">
                  Parar
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => void writeAllEmpty()}
                  disabled={!emptyWritable.length || ai.busy}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-eletrico text-sm font-semibold text-white hover:bg-eletrico/90 disabled:opacity-50"
                >
                  <Icon name="sparkles" size={15} /> Escrever capítulos vazios ({emptyWritable.length})
                </button>
                <p className="mt-2 text-[11px] leading-4 text-slate-400">Segue o plano, as especificações e a norma. Só cita as tuas fontes; o que faltar fica marcado entre [ ].</p>
              </>
            )}
          </div>
        )}
      </aside>

      {current ? (
        <section className="space-y-4">
          <div className="flex flex-col rounded-2xl bg-white ring-1 ring-slate-200/80">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
              <input
                value={current.title}
                onChange={(e) => edit({ title: e.target.value })}
                maxLength={150}
                aria-label="Título do capítulo"
                readOnly={preview}
                className="h-10 min-w-0 flex-1 rounded-xl px-2 text-base font-semibold hover:bg-slate-50 focus:bg-slate-50"
              />
              {linked.length > 0 && !auto && (
                <select
                  value=""
                  onChange={(e) => e.target.value !== "" && insertCitation(Number(e.target.value))}
                  aria-label="Inserir citação"
                  className="h-9 max-w-[200px] rounded-xl border border-slate-200 bg-white px-2 text-sm"
                >
                  <option value="">Inserir citação…</option>
                  {linked.map((s, i) => (
                    <option key={s.id} value={i}>
                      {inTextCitation(s, style)} {s.title.slice(0, 40)}
                    </option>
                  ))}
                </select>
              )}
              {!preview && (
                <button onClick={() => remove(current.id)} aria-label="Apagar capítulo" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                  <Icon name="trash" size={15} />
                </button>
              )}
            </div>
            {auto ? (
              <p className="p-6 text-sm leading-6 text-slate-500">
                «{current.title}» é gerado automaticamente na exportação, segundo a norma {STYLE_LABEL[style]} (com os dados da capa no separador Plano). Não precisas de escrever aqui.
              </p>
            ) : (
              <>
                {!preview && (
                  <div className="flex flex-wrap gap-2 border-b border-slate-100 px-3 py-2">
                    <button onClick={() => askAi("escrever")} disabled={ai.busy || !!bulk} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-eletrico px-3 text-xs font-semibold text-white hover:bg-eletrico/90 disabled:opacity-50">
                      <Icon name="sparkles" size={13} /> Escrever com a AI
                    </button>
                    <button
                      onClick={() => askAi("melhorar")}
                      disabled={ai.busy || !!bulk || !current.content.trim()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-nevoa px-3 text-xs font-semibold text-noite hover:bg-slate-200 disabled:opacity-50"
                    >
                      <Icon name="pencil" size={13} /> Melhorar o meu texto
                    </button>
                  </div>
                )}
                <textarea
                  ref={area}
                  value={current.content}
                  onChange={(e) => edit({ content: e.target.value })}
                  readOnly={preview || !!bulk}
                  aria-label={`Texto do capítulo ${current.title}`}
                  placeholder={"Escreve aqui, ou carrega em «Escrever com a AI».\n\n## Subtítulo\nParágrafos separados por uma linha em branco.\n- itens de lista começam por hífen\n> citação longa (mais de 3 linhas) começa por >"}
                  className="min-h-[460px] flex-1 resize-y p-5 font-serif text-[15px] leading-7 outline-none"
                />
              </>
            )}
            <p className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2 text-xs text-slate-400">
              <span>
                {wordCount(current.content)} palavras
                {markers > 0 && <span className="text-amber-600"> · {markers} marcação(ões) [ ] por completar</span>}
              </span>
              <span aria-live="polite" className={state === "error" ? "text-rose-600" : ""}>
                {preview ? "Pré-visualização" : state === "saving" ? "A guardar…" : state === "saved" ? "Guardado" : state === "error" ? (error ?? "Erro ao guardar") : "Gravação automática"}
              </span>
            </p>
          </div>
          {error && state !== "error" && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

          {aiFor && (ai.busy || ai.text || ai.error) && (
            <div className="rounded-2xl border-2 border-dashed border-eletrico/30 bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-eletrico">
                  {aiFor.mode === "escrever" ? "Rascunho da AI" : "Versão melhorada pela AI"} · {sections.find((s) => s.id === aiFor.id)?.title}
                </p>
                {ai.busy && (
                  <button onClick={ai.stop} className="text-xs text-slate-500 hover:text-noite">
                    Parar
                  </button>
                )}
              </div>
              {ai.error ? (
                <p className="mt-2 text-sm text-rose-600">{ai.error}</p>
              ) : (
                <div className="mt-2 max-h-[420px] overflow-y-auto whitespace-pre-wrap font-serif text-[15px] leading-7">{ai.text || "A escrever…"}</div>
              )}
              {!ai.busy && ai.text && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => acceptDraft("replace")} className="h-9 rounded-xl bg-noite px-3 text-sm font-semibold text-white hover:bg-noite-800">
                    {sections.find((s) => s.id === aiFor.id)?.content.trim() ? "Substituir o texto" : "Usar este texto"}
                  </button>
                  {sections.find((s) => s.id === aiFor.id)?.content.trim() && (
                    <button onClick={() => acceptDraft("append")} className="h-9 rounded-xl bg-nevoa px-3 text-sm font-semibold text-noite hover:bg-slate-200">
                      Acrescentar ao fim
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setAiFor(null);
                      ai.reset();
                    }}
                    className="h-9 rounded-xl px-3 text-sm text-slate-500 hover:bg-slate-50"
                  >
                    Descartar
                  </button>
                </div>
              )}
              <p className="mt-3 text-xs text-slate-400">Revê sempre: confirma as ideias atribuídas às fontes e completa as marcações entre [ ]. A AI não inventa fontes nem dados.</p>
            </div>
          )}
        </section>
      ) : (
        <p className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">Sem capítulos. Adiciona o primeiro.</p>
      )}
    </div>
  );
}

/* ================= Fontes ================= */

function SourcesTab({
  projectId,
  references,
  linked,
  library,
  materials,
  style,
  preview,
}: {
  projectId: string;
  references: { source: SourceData; ref: ReturnType<typeof formatReference> }[];
  linked: SourceData[];
  library: SourceData[];
  materials: { id: string; name: string }[];
  style: CitationStyle;
  preview: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const linkedIds = new Set(linked.map((s) => s.id));
  const available = library.filter((s) => !linkedIds.has(s.id));
  const incomplete = references.filter((r) => r.ref.missing.length).length;

  function toggle(sourceId: string, link: boolean) {
    setError(null);
    start(async () => {
      const res = await linkSource(projectId, sourceId, link);
      if (!res.ok) setError(res.error);
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(references.map((r) => r.ref.text).join("\n\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Não foi possível copiar.");
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Referências · {STYLE_LABEL[style]}</h2>
          {references.length > 0 && (
            <button onClick={copy} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-nevoa px-3 text-sm font-semibold text-noite hover:bg-slate-200">
              <Icon name={copied ? "check" : "share"} size={14} /> {copied ? "Copiado" : "Copiar lista"}
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500">{STYLE_FULL[style]} · ordem alfabética · a AI só cita estas fontes.</p>
        {incomplete > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <Icon name="alert" size={15} className="mt-0.5 shrink-0" /> {incomplete} referência(s) incompleta(s). Completa os dados na biblioteca — a AULORA não inventa o que falta.
          </p>
        )}
        {references.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Ainda não associaste fontes a este trabalho. Sem fontes, a AI escreve sem citações e marca [FONTE NECESSÁRIA].</p>
        ) : (
          <ol className="mt-3 space-y-3">
            {references.map(({ source, ref }) => (
              <li key={source.id} className="group flex items-start gap-3 text-sm leading-6">
                <p className={`min-w-0 flex-1 ${style === "apa" ? "pl-6 -indent-6" : ""}`}>
                  {ref.parts.map((p, k) => (p.b ? <strong key={k}>{p.t}</strong> : p.i ? <em key={k}>{p.t}</em> : <span key={k}>{p.t}</span>))}
                  {ref.missing.length > 0 && <span className="ml-2 text-xs text-amber-700">(falta: {ref.missing.join(", ")})</span>}
                </p>
                {!preview && (
                  <button onClick={() => toggle(source.id, false)} disabled={pending} aria-label={`Retirar ${source.title}`} className="shrink-0 rounded-lg p-1 text-slate-300 hover:text-rose-600">
                    <Icon name="close" size={14} />
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
        {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      </section>

      {!preview && (
        <div className="flex flex-wrap items-center gap-2">
          {available.length > 0 && (
            <select value="" onChange={(e) => e.target.value && toggle(e.target.value, true)} disabled={pending} className="h-10 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
              <option value="">Associar da biblioteca…</option>
              {available.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.authors[0]?.family ?? s.title.slice(0, 30)}
                  {s.year ? ` (${s.year})` : ""} — {s.title.slice(0, 60)}
                </option>
              ))}
            </select>
          )}
          {!adding && (
            <button onClick={() => setAdding(true)} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90">
              <Icon name="plus" size={15} /> Nova fonte
            </button>
          )}
          <Link href="/dashboard/research/sources" className="text-sm font-medium text-eletrico hover:underline">
            Abrir biblioteca
          </Link>
        </div>
      )}
      {adding && <SourceForm style={style} materials={materials} projectId={projectId} onDone={() => setAdding(false)} />}
    </div>
  );
}

/* ================= Revisão pela AI ================= */

const MODES = [
  { id: "pergunta", label: "Rever pergunta e objetivos" },
  { id: "capitulo", label: "Rever um capítulo" },
  { id: "metodologia", label: "Rever a metodologia" },
  { id: "fontes", label: "Como procurar fontes" },
  { id: "livre", label: "Pergunta livre" },
] as const;

function AiTab({ projectId, sections, preview }: { projectId: string; sections: WorkspaceSection[]; preview: boolean }) {
  const writable = sections.filter((s) => sectionRole(s.title) !== "auto");
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("pergunta");
  const [sectionId, setSectionId] = useState(writable[0]?.id ?? "");
  const [question, setQuestion] = useState("");
  const ai = useAiStream(AI_URL);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
        <h2 className="text-base font-semibold">Revisão pela AI</h2>
        <p className="mt-1 text-sm text-slate-500">Uma segunda leitura do teu trabalho, como faria um orientador. Para escrever capítulos, usa os botões no separador Capítulos.</p>
        <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="O que queres rever">
          {MODES.map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={mode === m.id}
              onClick={() => setMode(m.id)}
              className={`h-9 rounded-xl px-3 text-sm font-semibold ${mode === m.id ? "bg-noite text-white" : "bg-nevoa text-noite hover:bg-slate-200"}`}
            >
              {m.label}
            </button>
          ))}
        </div>
        {mode === "capitulo" && (
          <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} aria-label="Capítulo" className="mt-3 h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            {writable.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        )}
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={1500}
          rows={2}
          placeholder={mode === "livre" ? "Escreve a tua pergunta sobre o trabalho" : "Opcional: o que queres que a AI veja com mais atenção?"}
          className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={() => void ai.run({ projectId, mode, sectionId, question, content: sections.find((s) => s.id === sectionId)?.content })}
            disabled={ai.busy || preview || (mode === "livre" && !question.trim())}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90 disabled:opacity-60"
          >
            <Icon name="sparkles" size={15} /> {ai.busy ? "A analisar…" : "Pedir revisão"}
          </button>
          {ai.busy && (
            <button onClick={ai.stop} className="text-sm text-slate-500 hover:text-noite">
              Parar
            </button>
          )}
        </div>
      </section>

      {(ai.text || ai.error) && (
        <section className="rounded-2xl border-2 border-dashed border-eletrico/30 bg-white p-5 md:p-6">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-eletrico">
            <Icon name="sparkles" size={14} /> Revisão da Research AI
          </p>
          {ai.error ? <p className="mt-2 text-sm text-rose-600">{ai.error}</p> : <div className="mt-2 text-sm leading-6"><Markdown text={ai.text} /></div>}
        </section>
      )}
    </div>
  );
}

/* ================= Exportar ================= */

function ExportTab({
  project,
  projectId,
  sections,
  references,
  authorName,
  subjects,
}: {
  project: WorkspaceProject;
  projectId: string;
  sections: WorkspaceSection[];
  references: ReturnType<typeof formatReference>[];
  authorName: string;
  subjects: { id: string; name: string }[];
}) {
  const norm = project.citation_style;
  const subject = subjects.find((s) => s.id === project.subject_id)?.name ?? null;
  const writable = sections.filter((s) => sectionRole(s.title) !== "auto");
  const empty = writable.filter((s) => !s.content.trim()).length;
  const markers = writable.reduce((n, s) => n + countMarkers(s.content), 0);
  const missingCover = norm === "abnt" ? COVER_FIELDS.filter((f) => !(project[f.key] ?? "").trim()).map((f) => f.label.toLowerCase()) : [];
  const incompleteRefs = references.filter((r) => r.missing.length).length;

  function downloadDocx() {
    const bytes = buildDocx({
      norm,
      cover: {
        title: project.title,
        kindLabel: KIND_LABEL[project.kind],
        author: authorName,
        institution: project.institution,
        course: project.course,
        subject,
        advisor: project.advisor,
        city: project.city,
        year: String(new Date().getFullYear()),
      },
      sections,
      references: references.map((r) => r.parts),
    });
    const blob = new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileSlug(project.title)}.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const checks: { ok: boolean; text: string }[] = [
    { ok: empty === 0, text: empty ? `${empty} capítulo(s) vazio(s)` : "Todos os capítulos têm texto" },
    { ok: markers === 0, text: markers ? `${markers} marcação(ões) [ ] por completar` : "Sem marcações por completar" },
    { ok: references.length > 0 && incompleteRefs === 0, text: references.length === 0 ? "Sem referências associadas" : incompleteRefs ? `${incompleteRefs} referência(s) incompleta(s)` : "Referências completas" },
    ...(norm === "abnt" ? [{ ok: missingCover.length === 0, text: missingCover.length ? `Capa: falta ${missingCover.join(", ")}` : "Capa e folha de rosto completas" }] : []),
  ];

  return (
    <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
      <h2 className="text-base font-semibold">Exportar segundo a norma {STYLE_LABEL[norm]}</h2>
      <p className="mt-1 text-sm leading-6 text-slate-500">
        {norm === "abnt"
          ? "NBR 14724: capa, folha de rosto, elementos pré-textuais, sumário (o Word preenche as páginas ao abrir), secções numeradas (1 INTRODUÇÃO, 1.1 …), referências NBR 6023 e anexos. A4, margens 3/2 cm, Times 12, espaço 1,5, citações longas recuadas 4 cm."
          : "APA 7: página de título, resumo, corpo com títulos centrados a negrito, Referências com recuo francês. A4, margens 2,54 cm, Times 12, espaço duplo, número de página no canto superior direito."}
      </p>
      <ul className="mt-4 space-y-1.5">
        {checks.map((c) => (
          <li key={c.text} className={`flex items-center gap-2 text-sm ${c.ok ? "text-emerald-700" : "text-amber-700"}`}>
            <Icon name={c.ok ? "check" : "alert"} size={14} /> {c.text}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap gap-3">
        <button onClick={downloadDocx} className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90">
          <Icon name="download" size={15} /> Descarregar DOCX (Word)
        </button>
        <a href={`/dashboard/research/${projectId}/print`} target="_blank" rel="noopener" className="inline-flex h-10 items-center gap-2 rounded-xl bg-nevoa px-4 text-sm font-semibold text-noite hover:bg-slate-200">
          <Icon name="download" size={15} /> PDF (imprimir → guardar como PDF)
        </a>
      </div>
      <p className="mt-3 text-xs text-slate-400">O PDF usa o texto já gravado. No DOCX, quando o Word perguntar se quer atualizar os campos, responde «Sim» para o sumário ficar com as páginas.</p>
    </section>
  );
}
