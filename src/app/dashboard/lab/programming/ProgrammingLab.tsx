"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/dashboard/Markdown";
import { useAiStream } from "@/components/dashboard/useAiStream";
import { buildSrcdoc, MSG_TAG, type SandboxMessage } from "@/lib/lab/sandbox";
import { EXERCISES, LANG_LABEL, LEVEL_LABEL, exerciseById, startFiles, type Files, type Lang } from "@/lib/lab/exercises";
import { markLabDone, saveLabProject } from "../actions";

// O editor só carrega no browser e só nesta página (não pesa no resto da plataforma).
const CodeEditor = dynamic(() => import("@/components/lab/CodeEditor").then((m) => m.CodeEditor), {
  ssr: false,
  loading: () => <div className="h-full min-h-[260px] animate-pulse bg-slate-50" />,
});

type LogLine = { type: "log" | "warn" | "error" | "info"; text: string };
type TestState = { pass: boolean; got: string } | null;
const TIMEOUT_MS = 5000;
const TABS: Lang[] = ["html", "css", "js", "python"];

export type ProjectRef = { id: string; title: string; subject_id: string | null; status: string; tech: string };

export function ProgrammingLab({
  initialExercise,
  done: initialDone,
  project,
  projectFiles,
  subjects,
  preview,
}: {
  initialExercise: string | null;
  done: string[];
  project: ProjectRef | null;
  projectFiles: Partial<Files> | null;
  subjects: { id: string; name: string }[];
  preview: boolean;
}) {
  const router = useRouter();
  const [exId, setExId] = useState<string | null>(project ? null : initialExercise);
  const ex = exerciseById(exId);
  const [files, setFiles] = useState<Files>(() => (projectFiles ? { ...startFiles(null), html: "", css: "", js: "", ...projectFiles } : startFiles(ex)));
  const [tab, setTab] = useState<Lang>(ex?.focus ?? (projectFiles?.python && !projectFiles.html && !projectFiles.js ? "python" : "html"));
  const [editorKey, setEditorKey] = useState(0);
  const [srcdoc, setSrcdoc] = useState<string | null>(null);
  const [runId, setRunId] = useState("");
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [tests, setTests] = useState<TestState[]>([]);
  const [finished, setFinished] = useState(false);
  const [done, setDone] = useState(() => new Set(initialDone));
  const [notice, setNotice] = useState<string | null>(null);
  const [showSave, setShowSave] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const runRef = useRef("");
  const ai = useAiStream("/api/lab/explain");

  const testsRef = useRef<TestState[]>([]);
  const exRef = useRef(ex);
  useEffect(() => {
    exRef.current = ex;
  });

  /* Mensagens do iframe isolado: só aceita as da execução atual e da nossa moldura. */
  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (!frameRef.current || e.source !== frameRef.current.contentWindow) return;
      const d = e.data as SandboxMessage;
      if (!d || d.tag !== MSG_TAG || d.run !== runRef.current) return;
      if (d.type === "test") {
        testsRef.current = testsRef.current.map((t, i) => (i === d.index ? { pass: !!d.pass, got: String(d.got) } : t));
        setTests(testsRef.current);
      } else if (d.type === "done") {
        setFinished(true);
        const current = exRef.current;
        if (current && testsRef.current.length && testsRef.current.every((t) => t?.pass)) {
          setNotice("Todos os testes passaram. Bom trabalho!");
          setDone((s) => new Set(s).add(current.id));
          if (!preview) void markLabDone(`prog:${current.id}`);
        }
      } else {
        setLogs((l) => (l.length > 200 ? l : [...l, { type: d.type, text: String(d.text) }]));
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [preview]);

  /* Se a execução não terminar a tempo, a moldura é descartada. */
  useEffect(() => {
    if (!runId || finished) return;
    const t = setTimeout(() => {
      if (runRef.current !== runId) return;
      runRef.current = "";
      setSrcdoc(null);
      setLogs((l) => [...l, { type: "error", text: `A execução demorou mais de ${TIMEOUT_MS / 1000} s e foi parada.` }]);
    }, TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [runId, finished]);

  const run = useCallback(() => {
    const id = crypto.randomUUID();
    runRef.current = id;
    testsRef.current = (ex?.tests ?? []).map(() => null);
    setTests(testsRef.current);
    setLogs([]);
    setNotice(null);
    setFinished(false);
    setRunId(id);
    setSrcdoc(buildSrcdoc({ run: id, html: files.html, css: files.css, js: files.js, tests: ex?.tests }));
  }, [ex, files]);

  /* Ctrl/Cmd + Enter executa. */
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        run();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run]);

  function choose(id: string | null) {
    const next = exerciseById(id);
    setExId(id);
    setFiles(startFiles(next));
    setTab(next?.focus ?? "html");
    setEditorKey((k) => k + 1);
    setSrcdoc(null);
    runRef.current = "";
    setRunId("");
    setLogs([]);
    setTests([]);
    setNotice(null);
    ai.reset();
    if (project) router.replace("/dashboard/lab/programming" + (id ? `?ex=${id}` : ""));
  }

  function resetCode() {
    setFiles(startFiles(ex));
    setEditorKey((k) => k + 1);
  }

  const errors = useMemo(() => logs.filter((l) => l.type === "error").map((l) => l.text), [logs]);
  const failing = useMemo(
    () => (ex ? ex.tests.map((t, i) => ({ t, r: tests[i] })).filter((x) => x.r && !x.r.pass) : []),
    [ex, tests]
  );

  function explain() {
    const lang = tab === "js" ? "javascript" : tab;
    const code = tab === "python" ? files.python : tab === "html" ? files.html : tab === "css" ? files.css : files.js;
    const problem = [
      ...errors,
      ...failing.map((f) => `Teste falhou: ${f.t.label} — obtido ${f.r?.got}`),
    ].join("\n");
    void ai.run({ lang, code: code || files.js || files.html, error: problem, task: ex ? `${ex.title}: ${ex.task}` : "" });
  }

  const passCount = tests.filter((t) => t?.pass).length;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/dashboard/lab" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-eletrico">
            <Icon name="chevronLeft" size={14} /> AULORA Lab
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Programming Lab</h1>
          <p className="mt-1 text-sm text-slate-500">HTML, CSS e JavaScript correm no teu browser, isolados. Nada é executado no servidor.</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">Exercício</span>
          <select
            value={project ? "" : (exId ?? "")}
            onChange={(e) => choose(e.target.value || null)}
            className="h-10 max-w-[260px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
          >
            <option value="">{project ? `Projeto: ${project.title}` : "Modo livre (sem exercício)"}</option>
            {(["iniciante", "intermedio", "avancado"] as const).map((lvl) => (
              <optgroup key={lvl} label={LEVEL_LABEL[lvl]}>
                {EXERCISES.filter((e) => e.level === lvl).map((e) => (
                  <option key={e.id} value={e.id}>
                    {done.has(e.id) ? "✓ " : ""}
                    {e.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </header>

      {ex && (
        <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-nevoa px-2.5 py-0.5 text-[11px] font-semibold text-noite">{LEVEL_LABEL[ex.level]}</span>
            {done.has(ex.id) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <Icon name="check" size={12} /> Concluído
              </span>
            )}
          </div>
          <h2 className="mt-2 text-base font-semibold">{ex.title}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{ex.task}</p>
          <details className="mt-2 text-sm text-slate-500">
            <summary className="cursor-pointer select-none font-medium text-eletrico">Ver pista</summary>
            <p className="mt-1">{ex.hint}</p>
          </details>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Editor */}
        <section className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/80">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-2">
            <div role="tablist" aria-label="Ficheiros" className="flex relative overflow-x-auto">
              {TABS.map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition ${
                    tab === t ? "border-eletrico text-noite" : "border-transparent text-slate-500 hover:text-noite"
                  }`}
                >
                  {LANG_LABEL[t]}
                </button>
              ))}
            </div>
            <button onClick={resetCode} className="shrink-0 rounded-lg px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-50 hover:text-noite" title="Repor o código inicial">
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {tab === "python" && (
            <p className="flex items-start gap-2 bg-amber-50 px-4 py-2.5 text-xs leading-5 text-amber-800">
              <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
              A execução de Python ainda não está disponível no Lab (pendente: motor de Python no browser). Podes escrever o código e pedir à AULORA AI para o explicar.
            </p>
          )}
          <div className="flex-1">
            <CodeEditor
              key={`${editorKey}-${tab}`}
              lang={tab}
              label={`Código ${LANG_LABEL[tab]}`}
              value={files[tab]}
              onChange={(text) => setFiles((f) => ({ ...f, [tab]: text }))}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 p-3">
            <button
              onClick={run}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90"
            >
              <Icon name="play" size={15} /> Executar
            </button>
            <span className="hidden text-xs text-slate-400 sm:inline">Ctrl + Enter</span>
            <button
              onClick={explain}
              disabled={ai.busy}
              className="ml-auto inline-flex h-10 items-center gap-2 rounded-xl bg-nevoa px-3 text-sm font-semibold text-noite hover:bg-slate-200 disabled:opacity-60"
            >
              <Icon name="sparkles" size={15} /> {errors.length || failing.length ? "Explicar o erro" : "Explicar o código"}
            </button>
            {!preview && (
              <button
                onClick={() => setShowSave((v) => !v)}
                className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                <Icon name="folder" size={15} /> {project ? "Guardar" : "Guardar como projeto"}
              </button>
            )}
          </div>
          {showSave && (
            <SaveProject
              project={project}
              files={files}
              subjects={subjects}
              defaultTitle={ex?.title ?? ""}
              onSaved={(id) => {
                setShowSave(false);
                setNotice("Projeto guardado.");
                if (!project) router.replace(`/dashboard/lab/programming?p=${id}`);
              }}
            />
          )}
        </section>

        {/* Resultado */}
        <section className="flex min-h-[420px] flex-col gap-4">
          <div className="flex min-h-[220px] flex-1 flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/80">
            <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold">Resultado</p>
            {srcdoc ? (
              <iframe
                key={runId}
                ref={frameRef}
                title="Resultado do teu código"
                sandbox="allow-scripts"
                srcDoc={srcdoc}
                referrerPolicy="no-referrer"
                className="h-full min-h-[200px] w-full flex-1 bg-white"
              />
            ) : (
              <p className="flex flex-1 items-center justify-center p-6 text-center text-sm text-slate-400">Carrega em Executar para ver o resultado.</p>
            )}
          </div>

          <div className="rounded-2xl bg-noite p-4 text-sm text-slate-200">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Icon name="terminal" size={14} /> Consola
            </p>
            <div className="mt-2 max-h-48 space-y-1 overflow-y-auto font-mono text-[12.5px]" aria-live="polite">
              {logs.length === 0 ? (
                <p className="text-slate-500">{runId ? (finished ? "Sem mensagens." : "A executar…") : "Usa console.log() para ver valores aqui."}</p>
              ) : (
                logs.map((l, i) => (
                  <p key={i} className={`whitespace-pre-wrap break-words ${l.type === "error" ? "text-rose-300" : l.type === "warn" ? "text-amber-300" : ""}`}>
                    {l.type === "error" ? "✖ " : l.type === "warn" ? "⚠ " : "› "}
                    {l.text}
                  </p>
                ))
              )}
            </div>
          </div>

          {ex && (
            <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80">
              <p className="flex items-center justify-between text-sm font-semibold">
                Testes
                {tests.length > 0 && tests.every((t) => t) && (
                  <span className={passCount === tests.length ? "text-emerald-600" : "text-slate-500"}>
                    {passCount}/{tests.length}
                  </span>
                )}
              </p>
              <ul className="mt-2 space-y-1.5">
                {ex.tests.map((t, i) => {
                  const r = tests[i];
                  return (
                    <li key={t.label} className="flex items-start gap-2 text-sm">
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          !r ? "bg-slate-100 text-slate-400" : r.pass ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {!r ? "·" : r.pass ? "✓" : "✕"}
                      </span>
                      <span>
                        {t.label}
                        {r && !r.pass && <span className="block font-mono text-xs text-rose-600">obtido: {r.got}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </div>

      {notice && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <Icon name="check" size={16} /> {notice}
        </p>
      )}

      {(ai.text || ai.busy || ai.error) && (
        <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Icon name="sparkles" size={16} className="text-eletrico" /> AULORA AI
            </h2>
            {ai.busy && (
              <button onClick={ai.stop} className="text-xs font-medium text-slate-500 hover:text-noite">
                Parar
              </button>
            )}
          </div>
          {ai.error ? (
            <p className="mt-2 text-sm text-rose-600">{ai.error}</p>
          ) : ai.text ? (
            <div className="mt-2 text-sm leading-6">
              <Markdown text={ai.text} />
            </div>
          ) : (
            <p className="mt-2 animate-pulse text-sm text-slate-400">A analisar o teu código…</p>
          )}
          <p className="mt-3 text-xs text-slate-400">A AI dá pistas, não a solução completa. Confirma sempre executando o código.</p>
        </section>
      )}
    </div>
  );
}

function SaveProject({
  project,
  files,
  subjects,
  defaultTitle,
  onSaved,
}: {
  project: ProjectRef | null;
  files: Files;
  subjects: { id: string; name: string }[];
  defaultTitle: string;
  onSaved: (id: string) => void;
}) {
  const [title, setTitle] = useState(project?.title ?? defaultTitle);
  const [subjectId, setSubjectId] = useState(project?.subject_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    setError(null);
    const onlyPython = files.python.trim() && !files.html.trim() && !files.js.trim();
    start(async () => {
      const res = await saveLabProject({
        id: project?.id ?? null,
        title,
        tech: project?.tech ?? (onlyPython ? "python" : "web"),
        status: project?.status ?? "em_curso",
        subjectId: subjectId || null,
        files,
      });
      if (!res.ok) setError(res.error);
      else onSaved(res.id);
    });
  }

  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 bg-slate-50/60 p-3">
      <label className="min-w-[180px] flex-1 text-xs font-medium text-slate-500">
        Nome do projeto
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-noite" />
      </label>
      <label className="text-xs font-medium text-slate-500">
        Disciplina
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="mt-1 block h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-noite">
          <option value="">Nenhuma</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <button onClick={save} disabled={pending || !title.trim()} className="h-10 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800 disabled:opacity-60">
        {pending ? "A guardar…" : "Guardar"}
      </button>
      {error && <p className="w-full text-sm text-rose-600">{error}</p>}
    </div>
  );
}
