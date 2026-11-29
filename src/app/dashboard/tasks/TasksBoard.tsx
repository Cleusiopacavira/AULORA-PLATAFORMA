"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import {
  TASK_PRIORITY,
  TASK_STATUS,
  type SubjectRef,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/academic/constants";
import { addDays, dayKey, dueLabel, fromLocalInput, toLocalInput } from "@/lib/academic/format";
import { deleteTask, saveTask, setTaskCompleted } from "@/app/dashboard/actions";
import { Icon } from "@/components/ui/Icon";
import {
  DeleteButton,
  EmptyState,
  Field,
  FormError,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  SubjectDot,
  Textarea,
  buttonStyles,
  useAction,
} from "@/components/dashboard/ui";

type Filter = "open" | "completed" | "all";

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  high: "bg-red-50 text-red-700 ring-red-100",
  medium: "bg-amber-50 text-amber-700 ring-amber-100",
  low: "bg-slate-100 text-slate-600 ring-slate-200",
};

const DUE_STYLE = {
  overdue: "text-red-600",
  today: "text-eletrico",
  soon: "text-slate-600",
  later: "text-slate-500",
};

export function TasksBoard({
  tasks,
  subjects,
  todayKey,
}: {
  tasks: Task[];
  subjects: SubjectRef[];
  todayKey: string;
}) {
  const [filter, setFilter] = useState<Filter>("open");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [editing, setEditing] = useState<Task | "new" | null>(null);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const visible = tasks.filter((t) => {
    const done = t.status === "completed";
    if (filter === "open" && done) return false;
    if (filter === "completed" && !done) return false;
    if (subjectFilter && t.subject_id !== subjectFilter) return false;
    return true;
  });

  const weekEnd = addDays(todayKey, 7);
  const groups: { key: string; title: string; items: Task[] }[] = [];
  if (filter === "completed") {
    groups.push({ key: "done", title: "Concluídas", items: visible });
  } else {
    const g = { overdue: [] as Task[], today: [] as Task[], week: [] as Task[], later: [] as Task[], none: [] as Task[], done: [] as Task[] };
    for (const t of visible) {
      if (t.status === "completed") g.done.push(t);
      else if (!t.due_date) g.none.push(t);
      else {
        const k = dayKey(t.due_date);
        if (k < todayKey) g.overdue.push(t);
        else if (k === todayKey) g.today.push(t);
        else if (k <= weekEnd) g.week.push(t);
        else g.later.push(t);
      }
    }
    groups.push(
      { key: "overdue", title: "Em atraso", items: g.overdue },
      { key: "today", title: "Hoje", items: g.today },
      { key: "week", title: "Próximos 7 dias", items: g.week },
      { key: "later", title: "Mais tarde", items: g.later },
      { key: "none", title: "Sem prazo", items: g.none },
      { key: "done", title: "Concluídas", items: g.done }
    );
  }

  const openCount = tasks.filter((t) => t.status !== "completed").length;
  const overdueCount = tasks.filter(
    (t) => t.status !== "completed" && t.due_date && dayKey(t.due_date) < todayKey
  ).length;

  return (
    <>
      <PageHeader
        title="Tarefas"
        description={
          tasks.length === 0
            ? "Organiza trabalhos, leituras e entregas por disciplina e prazo."
            : `${openCount} por fazer${overdueCount ? ` · ${overdueCount} em atraso` : ""}`
        }
        action={
          <button type="button" onClick={() => setEditing("new")} className={buttonStyles.primary}>
            <Icon name="plus" size={16} /> Nova tarefa
          </button>
        }
      />

      {tasks.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="tablist" aria-label="Filtrar tarefas" className="inline-flex w-fit rounded-xl bg-white p-1 ring-1 ring-slate-200">
            {(
              [
                ["open", "Por fazer"],
                ["completed", "Concluídas"],
                ["all", "Todas"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                  filter === key ? "bg-noite text-white" : "text-slate-600 hover:text-noite"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {subjects.length > 0 && (
            <div className="w-full sm:w-56">
              <Select
                aria-label="Filtrar por disciplina"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
              >
                <option value="">Todas as disciplinas</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      )}

      {tasks.length === 0 ? (
        <EmptyState
          icon="tasks"
          title="Ainda não tens tarefas"
          description="Cria a primeira tarefa e define um prazo. Os prazos aparecem também no teu Planner."
          action={
            <button type="button" onClick={() => setEditing("new")} className={buttonStyles.primary}>
              <Icon name="plus" size={16} /> Criar tarefa
            </button>
          }
        />
      ) : visible.length === 0 ? (
        <div className="rounded-2xl bg-white px-6 py-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">
          {filter === "completed" ? "Ainda não concluíste nenhuma tarefa com estes filtros." : "Nada por fazer aqui. Bom trabalho!"}
        </div>
      ) : (
        <div className="space-y-6">
          {groups
            .filter((g) => g.items.length > 0)
            .map((group) => (
              <section key={group.key} aria-labelledby={`grp-${group.key}`}>
                <h2
                  id={`grp-${group.key}`}
                  className={`mb-2 flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-[0.12em] ${
                    group.key === "overdue" ? "text-red-600" : "text-slate-500"
                  }`}
                >
                  {group.title}
                  <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-600">
                    {group.items.length}
                  </span>
                </h2>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                  {group.items.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      subject={task.subject_id ? subjectMap.get(task.subject_id) : undefined}
                      todayKey={todayKey}
                      onEdit={() => setEditing(task)}
                    />
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}

      <TaskFormModal
        key={editing === "new" ? "new" : editing?.id ?? "closed"}
        task={editing}
        subjects={subjects}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

function TaskRow({
  task,
  subject,
  todayKey,
  onEdit,
}: {
  task: Task;
  subject?: SubjectRef;
  todayKey: string;
  onEdit: () => void;
}) {
  const done = task.status === "completed";
  const [optimisticDone, setOptimisticDone] = useOptimistic(done);
  const [, startTransition] = useTransition();
  const [error, setError] = useState(false);

  function toggle() {
    setError(false);
    startTransition(async () => {
      setOptimisticDone(!done);
      const res = await setTaskCompleted(task.id, !done).catch(() => ({ ok: false as const, error: "" }));
      if (!res.ok) setError(true);
    });
  }

  const due = task.due_date ? dueLabel(task.due_date, todayKey) : null;
  const priority = task.priority ?? "medium";

  return (
    <li className="group flex items-start gap-3 px-4 py-3.5 transition hover:bg-slate-50/70 sm:px-5">
      <button
        type="button"
        role="checkbox"
        aria-checked={optimisticDone}
        aria-label={optimisticDone ? `Marcar "${task.title}" como por fazer` : `Concluir "${task.title}"`}
        onClick={toggle}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition ${
          optimisticDone
            ? "border-eletrico bg-eletrico text-white"
            : "border-slate-300 hover:border-eletrico"
        }`}
      >
        {optimisticDone && <Icon name="check" size={12} strokeWidth={3} />}
      </button>

      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <p className={`text-sm font-medium ${optimisticDone ? "text-slate-400 line-through" : "text-noite"}`}>
          {task.title}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {subject && (
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <SubjectDot color={subject.color} />
              {subject.name}
            </span>
          )}
          {due && !optimisticDone && (
            <span className={`inline-flex items-center gap-1 font-medium ${DUE_STYLE[due.tone]}`}>
              <Icon name="clock" size={12} />
              {due.text}
            </span>
          )}
          {task.status === "in_progress" && !optimisticDone && (
            <span className="font-medium text-eletrico">Em curso</span>
          )}
          {error && <span className="text-red-600">Não foi possível atualizar.</span>}
        </div>
      </button>

      {!optimisticDone && (
        <span
          className={`hidden shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset sm:inline ${PRIORITY_STYLE[priority]}`}
        >
          {TASK_PRIORITY[priority]}
        </span>
      )}
    </li>
  );
}

function TaskFormModal({
  task,
  subjects,
  onClose,
}: {
  task: Task | "new" | null;
  subjects: SubjectRef[];
  onClose: () => void;
}) {
  const existing = task && task !== "new" ? task : null;
  const initialDue = toLocalInput(existing?.due_date ?? null);
  const hadTime = existing?.due_date ? initialDue.time !== "23:59" : false;

  const [title, setTitle] = useState(existing?.title ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [subjectId, setSubjectId] = useState(existing?.subject_id ?? "");
  const [date, setDate] = useState(initialDue.date);
  const [time, setTime] = useState(hadTime ? initialDue.time : "");
  const [priority, setPriority] = useState<TaskPriority>(existing?.priority ?? "medium");
  const [status, setStatus] = useState<TaskStatus>(existing?.status ?? "pending");

  const save = useAction();
  const remove = useAction();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      save.setError("Indica o título da tarefa.");
      return;
    }
    save.run(
      () =>
        saveTask({
          id: existing?.id,
          title,
          description,
          subject_id: subjectId || null,
          due_date: fromLocalInput(date, time),
          priority,
          status,
        }),
      onClose
    );
  }

  return (
    <Modal
      open={task !== null}
      onClose={onClose}
      title={existing ? "Editar tarefa" : "Nova tarefa"}
      footer={
        <>
          {existing && (
            <DeleteButton pending={remove.pending} onConfirm={() => remove.run(() => deleteTask(existing.id), onClose)} />
          )}
          <button type="button" onClick={onClose} className={buttonStyles.secondary}>
            Cancelar
          </button>
          <button type="submit" form="task-form" disabled={save.pending} className={buttonStyles.primary}>
            {save.pending && <Spinner />}
            {existing ? "Guardar" : "Criar tarefa"}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError>{save.error || remove.error}</FormError>

        <Field label="Título" htmlFor="task-title">
          <Input
            id="task-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Relatório de Física"
            maxLength={200}
            autoFocus
            required
          />
        </Field>

        <Field label="Disciplina" htmlFor="task-subject">
          <Select id="task-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Sem disciplina</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          {subjects.length === 0 && (
            <p className="mt-1.5 text-xs text-slate-500">
              Ainda não tens disciplinas.{" "}
              <Link href="/dashboard/subjects" className="font-medium text-eletrico hover:underline">
                Adiciona-as em Disciplinas
              </Link>
              .
            </p>
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prazo" htmlFor="task-date">
            <Input id="task-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Hora (opcional)" htmlFor="task-time">
            <Input id="task-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={!date} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prioridade" htmlFor="task-priority">
            <Select id="task-priority" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              {Object.entries(TASK_PRIORITY).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Estado" htmlFor="task-status">
            <Select id="task-status" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {Object.entries(TASK_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Notas" htmlFor="task-description">
          <Textarea
            id="task-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detalhes, links, o que falta fazer…"
            maxLength={2000}
          />
        </Field>
      </form>
    </Modal>
  );
}
