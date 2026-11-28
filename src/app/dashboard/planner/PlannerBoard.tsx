"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  EVENT_TYPES,
  type CalendarEvent,
  type EventType,
  type SubjectRef,
  type Task,
} from "@/lib/academic/constants";
import {
  addDays,
  dayKey,
  formatKeyDayMonth,
  formatKeyWeekday,
  formatTime,
  fromLocalInput,
  isEndOfDay,
  toLocalInput,
} from "@/lib/academic/format";
import { deleteEvent, saveEvent } from "@/app/dashboard/actions";
import { Icon } from "@/components/ui/Icon";
import {
  DeleteButton,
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

const TYPE_STYLE: Record<EventType, string> = {
  class: "bg-aurora-50 text-eletrico",
  exam: "bg-noite text-white",
  study: "bg-emerald-50 text-emerald-700",
  meeting: "bg-amber-50 text-amber-700",
  other: "bg-slate-100 text-slate-600",
};

type Draft = { event: CalendarEvent | null; date: string };

export function PlannerBoard({
  weekStart,
  todayKey,
  events,
  tasks,
  subjects,
}: {
  weekStart: string;
  todayKey: string;
  events: CalendarEvent[];
  tasks: Task[];
  subjects: SubjectRef[];
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekEnd = days[6];
  const isCurrentWeek = days.includes(todayKey);

  const eventsByDay = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    const k = dayKey(e.start_at);
    eventsByDay.set(k, [...(eventsByDay.get(k) ?? []), e]);
  }
  const tasksByDay = new Map<string, Task[]>();
  for (const t of tasks) {
    if (!t.due_date) continue;
    const k = dayKey(t.due_date);
    tasksByDay.set(k, [...(tasksByDay.get(k) ?? []), t]);
  }

  const rangeLabel = `${formatKeyDayMonth(weekStart)} – ${formatKeyDayMonth(weekEnd)}`;

  return (
    <>
      <PageHeader
        title="Planner"
        description={`Semana de ${rangeLabel}`}
        action={
          <>
            <div className="inline-flex items-center rounded-xl bg-white ring-1 ring-slate-200">
              <Link
                href={`/dashboard/planner?semana=${addDays(weekStart, -7)}`}
                aria-label="Semana anterior"
                className="flex h-10 w-10 items-center justify-center rounded-l-xl text-slate-600 transition hover:bg-slate-50 hover:text-noite"
              >
                <Icon name="chevronLeft" size={18} />
              </Link>
              <Link
                href="/dashboard/planner"
                aria-current={isCurrentWeek ? "page" : undefined}
                className="flex h-10 items-center border-x border-slate-200 px-3.5 text-sm font-medium text-noite transition hover:bg-slate-50"
              >
                Hoje
              </Link>
              <Link
                href={`/dashboard/planner?semana=${addDays(weekStart, 7)}`}
                aria-label="Semana seguinte"
                className="flex h-10 w-10 items-center justify-center rounded-r-xl text-slate-600 transition hover:bg-slate-50 hover:text-noite"
              >
                <Icon name="chevronRight" size={18} />
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setDraft({ event: null, date: isCurrentWeek ? todayKey : weekStart })}
              className={buttonStyles.primary}
            >
              <Icon name="plus" size={16} /> Novo evento
            </button>
          </>
        }
      />

      <div className="grid gap-3 lg:grid-cols-7">
        {days.map((key) => {
          const isToday = key === todayKey;
          const dayEvents = eventsByDay.get(key) ?? [];
          const dayTasks = tasksByDay.get(key) ?? [];
          const empty = dayEvents.length === 0 && dayTasks.length === 0;

          return (
            <section
              key={key}
              aria-label={`${formatKeyWeekday(key)} ${formatKeyDayMonth(key)}`}
              className={`group flex flex-col rounded-2xl bg-white ring-1 lg:min-h-[22rem] ${
                isToday ? "ring-2 ring-eletrico" : "ring-slate-200"
              }`}
            >
              <div className="flex items-center justify-between px-3.5 pb-2 pt-3">
                <div className="flex items-baseline gap-2 lg:flex-col lg:gap-0">
                  <span className={`text-xs font-semibold uppercase tracking-wide ${isToday ? "text-eletrico" : "text-slate-500"}`}>
                    {formatKeyWeekday(key)}
                  </span>
                  <span className="font-display text-lg font-semibold">{formatKeyDayMonth(key)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDraft({ event: null, date: key })}
                  aria-label={`Adicionar evento a ${formatKeyDayMonth(key)}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-noite lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
                >
                  <Icon name="plus" size={16} />
                </button>
              </div>

              <div className="flex flex-1 flex-col gap-1.5 px-2 pb-2.5">
                {dayEvents.map((e) => {
                  const subject = e.subject_id ? subjectMap.get(e.subject_id) : undefined;
                  const type = e.event_type ?? "other";
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setDraft({ event: e, date: key })}
                      className="w-full rounded-xl border border-slate-100 bg-white p-2.5 text-left transition hover:border-slate-200 hover:shadow-sm"
                      style={{ borderLeft: `3px solid ${subject?.color ?? "#CBD5E1"}` }}
                    >
                      <p className="text-[11px] font-medium tabular-nums text-slate-500">
                        {formatTime(e.start_at)}
                        {e.end_at && ` – ${formatTime(e.end_at)}`}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-sm font-medium leading-snug">{e.title}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${TYPE_STYLE[type]}`}>
                          {EVENT_TYPES[type]}
                        </span>
                        {e.location && (
                          <span className="inline-flex items-center gap-0.5 truncate text-[11px] text-slate-500">
                            <Icon name="mapPin" size={11} />
                            {e.location}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}

                {dayTasks.map((t) => {
                  const done = t.status === "completed";
                  const subject = t.subject_id ? subjectMap.get(t.subject_id) : undefined;
                  return (
                    <Link
                      key={t.id}
                      href="/dashboard/tasks"
                      className="flex items-start gap-2 rounded-xl bg-nevoa px-2.5 py-2 text-left transition hover:bg-aurora-50"
                    >
                      <Icon
                        name={done ? "check" : "tasks"}
                        size={14}
                        className={`mt-0.5 shrink-0 ${done ? "text-slate-400" : "text-eletrico"}`}
                      />
                      <span className="min-w-0">
                        <span className={`line-clamp-2 text-xs font-medium ${done ? "text-slate-400 line-through" : ""}`}>
                          {t.title}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                          {subject && <SubjectDot color={subject.color} className="h-1.5 w-1.5" />}
                          Prazo{t.due_date && !isEndOfDay(t.due_date) ? ` ${formatTime(t.due_date)}` : ""}
                        </span>
                      </span>
                    </Link>
                  );
                })}

                {empty && <p className="px-1.5 py-1 text-xs text-slate-400 lg:pt-2">Livre</p>}
              </div>
            </section>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
        {Object.entries(EVENT_TYPES).map(([k, v]) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={`h-3 w-3 rounded ring-1 ring-inset ring-slate-300/60 ${TYPE_STYLE[k as EventType].split(" ")[0]}`} />
            {v}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <Icon name="tasks" size={12} className="text-eletrico" /> Prazo de tarefa
        </span>
      </div>

      <EventModal
        key={draft ? draft.event?.id ?? `new-${draft.date}` : "closed"}
        draft={draft}
        subjects={subjects}
        onClose={() => setDraft(null)}
      />
    </>
  );
}

function EventModal({
  draft,
  subjects,
  onClose,
}: {
  draft: Draft | null;
  subjects: SubjectRef[];
  onClose: () => void;
}) {
  const existing = draft?.event ?? null;
  const start = toLocalInput(existing?.start_at ?? null);
  const end = toLocalInput(existing?.end_at ?? null);

  const [title, setTitle] = useState(existing?.title ?? "");
  const [type, setType] = useState<EventType>(existing?.event_type ?? "class");
  const [subjectId, setSubjectId] = useState(existing?.subject_id ?? "");
  const [date, setDate] = useState(existing ? start.date : draft?.date ?? "");
  const [startTime, setStartTime] = useState(existing ? start.time : "08:00");
  const [endTime, setEndTime] = useState(existing ? end.time : "10:00");
  const [location, setLocation] = useState(existing?.location ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const save = useAction();
  const remove = useAction();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return save.setError("Indica o título do evento.");
    if (!date || !startTime) return save.setError("Indica a data e a hora de início.");
    if (endTime && endTime <= startTime) return save.setError("O fim tem de ser depois do início.");

    save.run(
      () =>
        saveEvent({
          id: existing?.id,
          title,
          event_type: type,
          subject_id: subjectId || null,
          start_at: fromLocalInput(date, startTime) ?? "",
          end_at: endTime ? fromLocalInput(date, endTime) : null,
          location,
          description,
        }),
      onClose
    );
  }

  return (
    <Modal
      open={draft !== null}
      onClose={onClose}
      title={existing ? "Editar evento" : "Novo evento"}
      footer={
        <>
          {existing && (
            <DeleteButton pending={remove.pending} onConfirm={() => remove.run(() => deleteEvent(existing.id), onClose)} />
          )}
          <button type="button" onClick={onClose} className={buttonStyles.secondary}>
            Cancelar
          </button>
          <button type="submit" form="event-form" disabled={save.pending} className={buttonStyles.primary}>
            {save.pending && <Spinner />}
            {existing ? "Guardar" : "Criar evento"}
          </button>
        </>
      }
    >
      <form id="event-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError>{save.error || remove.error}</FormError>

        <Field label="Título" htmlFor="ev-title">
          <Input
            id="ev-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Aula de Cálculo II"
            maxLength={200}
            autoFocus
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tipo" htmlFor="ev-type">
            <Select id="ev-type" value={type} onChange={(e) => setType(e.target.value as EventType)}>
              {Object.entries(EVENT_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Disciplina" htmlFor="ev-subject">
            <Select id="ev-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">Sem disciplina</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label="Data" htmlFor="ev-date" className="col-span-2 sm:col-span-1">
            <Input id="ev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Início" htmlFor="ev-start">
            <Input id="ev-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </Field>
          <Field label="Fim" htmlFor="ev-end">
            <Input id="ev-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </Field>
        </div>

        <Field label="Local (opcional)" htmlFor="ev-location">
          <Input
            id="ev-location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Ex.: Sala 2.14"
            maxLength={160}
          />
        </Field>

        <Field label="Notas (opcional)" htmlFor="ev-description">
          <Textarea id="ev-description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
        </Field>
      </form>
    </Modal>
  );
}
