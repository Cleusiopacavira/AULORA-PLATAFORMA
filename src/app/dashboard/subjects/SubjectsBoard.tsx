"use client";

import { useEffect, useState } from "react";
import {
  ASSESSMENT_TYPES,
  SUBJECT_COLORS,
  isKeyOf,
  type Assessment,
  type AssessmentType,
  type Subject,
} from "@/lib/academic/constants";
import { formatKeyDayMonth, formatKeyWeekday, keyToDate } from "@/lib/academic/format";
import { formatGrade, normalize, overallAverage, subjectAverage } from "@/lib/academic/grades";
import { deleteAssessment, deleteSubject, saveAssessment, saveSubject } from "@/app/dashboard/actions";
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
  Textarea,
  buttonStyles,
  useAction,
} from "@/components/dashboard/ui";

type AssessmentDraft = { subjectId: string; assessment: Assessment | null };

/** Preferência "mostrar notas" (as notas são opcionais; por defeito ficam escondidas). */
const GRADES_KEY = "aulora-mostrar-notas";

function gradeTone(value: number | null, scale: number) {
  if (value === null) return "text-slate-400";
  const ratio = value / scale;
  if (ratio >= 0.7) return "text-eletrico";
  if (ratio >= 0.5) return "text-noite";
  return "text-red-600";
}

/** Dias até uma data "AAAA-MM-DD" (negativo = já passou). */
function daysUntil(key: string, todayKey: string) {
  return Math.round((keyToDate(key).getTime() - keyToDate(todayKey).getTime()) / 86_400_000);
}

function whenLabel(days: number) {
  if (days === 0) return "Hoje";
  if (days === 1) return "Amanhã";
  if (days < 0) return days === -1 ? "Ontem" : `Há ${-days} dias`;
  return `Em ${days} dias`;
}

export function SubjectsBoard({
  subjects,
  assessments,
  scale,
  todayKey,
}: {
  subjects: Subject[];
  assessments: Assessment[];
  scale: number;
  todayKey: string;
}) {
  const [editingSubject, setEditingSubject] = useState<Subject | "new" | null>(null);
  const [assessmentDraft, setAssessmentDraft] = useState<AssessmentDraft | null>(null);
  const [showGrades, setShowGrades] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferência guardada no browser
      setShowGrades(localStorage.getItem(GRADES_KEY) === "1");
    } catch {}
  }, []);

  function toggleGrades() {
    const next = !showGrades;
    setShowGrades(next);
    try {
      localStorage.setItem(GRADES_KEY, next ? "1" : "0");
    } catch {}
  }

  // Avaliações de cada disciplina: as próximas primeiro (por data), depois as passadas e as sem data.
  const bySubject = new Map<string, Assessment[]>();
  for (const a of assessments) {
    const list = bySubject.get(a.subject_id) ?? [];
    list.push(a);
    bySubject.set(a.subject_id, list);
  }
  const rank = (a: Assessment) => (!a.assessment_date ? 2 : a.assessment_date >= todayKey ? 0 : 1);
  for (const list of bySubject.values()) {
    list.sort((x, y) => rank(x) - rank(y) || (rank(x) === 1 ? (y.assessment_date ?? "").localeCompare(x.assessment_date ?? "") : (x.assessment_date ?? "").localeCompare(y.assessment_date ?? "")));
  }

  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const upcoming = assessments
    .filter((a) => a.assessment_date && a.assessment_date >= todayKey)
    .sort((x, y) => x.assessment_date!.localeCompare(y.assessment_date!));
  const next = upcoming[0];
  const thisWeek = upcoming.filter((a) => daysUntil(a.assessment_date!, todayKey) <= 7).length;

  const averages = subjects.map((s) => subjectAverage(bySubject.get(s.id) ?? [], scale));
  const overall = overallAverage(averages);
  const graded = assessments.filter((a) => a.grade).length;

  return (
    <>
      <PageHeader
        title="Disciplinas"
        description="As tuas disciplinas e as datas de testes, exames e trabalhos."
        action={
          <>
            {subjects.length > 0 && (
              <button type="button" onClick={toggleGrades} aria-pressed={showGrades} className={buttonStyles.secondary}>
                <Icon name={showGrades ? "eyeOff" : "chart"} size={16} /> {showGrades ? "Esconder notas" : "Mostrar notas"}
              </button>
            )}
            <button type="button" onClick={() => setEditingSubject("new")} className={buttonStyles.primary}>
              <Icon name="plus" size={16} /> Nova disciplina
            </button>
          </>
        }
      />

      {subjects.length === 0 ? (
        <EmptyState
          icon="book"
          title="Adiciona as tuas disciplinas"
          description="Começa pelas disciplinas deste semestre. Depois marca os testes e exames para a AULORA AI te ajudar a preparar."
          action={
            <button type="button" onClick={() => setEditingSubject("new")} className={buttonStyles.primary}>
              <Icon name="plus" size={16} /> Adicionar disciplina
            </button>
          }
        />
      ) : (
        <>
          {/* RESUMO */}
          <div className="stagger grid gap-4 sm:grid-cols-3">
            <div className="relative overflow-hidden rounded-2xl bg-noite p-5 text-white">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-eletrico-claro">Próxima avaliação</p>
              {next ? (
                <>
                  <p className="mt-2 font-display text-2xl font-semibold tracking-tight">{whenLabel(daysUntil(next.assessment_date!, todayKey))}</p>
                  <p className="mt-1 truncate text-sm text-slate-300">
                    {next.title} · {subjectName.get(next.subject_id)}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-2 font-display text-2xl font-semibold tracking-tight">Nenhuma marcada</p>
                  <p className="mt-1 text-sm text-slate-300">Adiciona as datas dos teus testes.</p>
                </>
              )}
            </div>
            <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Disciplinas</p>
              <p className="mt-2 font-display text-4xl font-semibold tracking-tight">{subjects.length}</p>
              <p className="mt-1 text-xs text-slate-500">neste semestre</p>
            </div>
            {showGrades ? (
              <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Média geral</p>
                <p className="mt-2 font-display text-4xl font-semibold tracking-tight">
                  {formatGrade(overall)}
                  <span className="ml-1 text-lg font-medium text-slate-400">/{scale}</span>
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {graded} de {assessments.length} avaliações com nota
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Próximos 7 dias</p>
                <p className="mt-2 font-display text-4xl font-semibold tracking-tight">{thisWeek}</p>
                <p className="mt-1 text-xs text-slate-500">{thisWeek === 1 ? "avaliação marcada" : "avaliações marcadas"}</p>
              </div>
            )}
          </div>

          {/* DISCIPLINAS */}
          <div className="stagger grid gap-5 xl:grid-cols-2">
            {subjects.map((subject, i) => {
              const list = bySubject.get(subject.id) ?? [];
              const avg = averages[i];
              return (
                <section
                  key={subject.id}
                  aria-labelledby={`subj-${subject.id}`}
                  className="flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/80"
                >
                  <div className="flex items-start gap-4 border-b border-slate-100 p-5">
                    <span
                      aria-hidden
                      className="mt-1 h-10 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: subject.color ?? SUBJECT_COLORS[0] }}
                    />
                    <div className="min-w-0 flex-1">
                      <h2 id={`subj-${subject.id}`} className="truncate text-base font-semibold">
                        {subject.name}
                      </h2>
                      <p className="mt-0.5 truncate text-sm text-slate-500">
                        {subject.teacher_name || "Sem professor indicado"}
                      </p>
                    </div>
                    {showGrades && (
                      <div className="text-right">
                        <p className={`font-display text-2xl font-semibold tracking-tight ${gradeTone(avg, scale)}`}>
                          {formatGrade(avg)}
                        </p>
                        <p className="text-[11px] text-slate-400">média</p>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingSubject(subject)}
                      aria-label={`Editar ${subject.name}`}
                      className="-mr-2 -mt-1 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-noite"
                    >
                      <Icon name="pencil" size={15} />
                    </button>
                  </div>

                  {list.length === 0 ? (
                    <p className="px-5 py-6 text-sm text-slate-500">Ainda sem testes ou exames marcados.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {list.map((a) => {
                        const value = a.grade ? normalize(a.grade.score, a.grade.max_score, scale) : null;
                        const type = isKeyOf(ASSESSMENT_TYPES, a.assessment_type) ? ASSESSMENT_TYPES[a.assessment_type] : a.assessment_type;
                        const days = a.assessment_date ? daysUntil(a.assessment_date, todayKey) : null;
                        const soon = days !== null && days >= 0 && days <= 3;
                        const past = days !== null && days < 0;
                        return (
                          <li key={a.id}>
                            <button
                              type="button"
                              onClick={() => setAssessmentDraft({ subjectId: subject.id, assessment: a })}
                              className={`flex w-full items-center gap-4 px-5 py-3 text-left transition hover:bg-slate-50 ${past && !showGrades ? "opacity-60" : ""}`}
                            >
                              {/* Data em destaque */}
                              <span
                                className={`flex w-12 shrink-0 flex-col items-center rounded-lg py-1.5 ${
                                  soon ? "bg-eletrico text-white" : "bg-nevoa text-noite"
                                }`}
                                aria-hidden
                              >
                                {a.assessment_date ? (
                                  <>
                                    <span className={`text-[10px] font-semibold uppercase ${soon ? "text-white/80" : "text-slate-500"}`}>
                                      {formatKeyWeekday(a.assessment_date).slice(0, 3)}
                                    </span>
                                    <span className="font-display text-base font-semibold leading-tight">{Number(a.assessment_date.slice(8))}</span>
                                  </>
                                ) : (
                                  <span className="py-1.5 text-[10px] font-medium text-slate-400">s/ data</span>
                                )}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">{a.title}</p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {[type, a.assessment_date && formatKeyDayMonth(a.assessment_date), showGrades && `peso ${formatGrade(a.weight, 0)}`]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              </div>
                              {showGrades ? (
                                a.grade ? (
                                  <span className={`text-sm font-semibold tabular-nums ${gradeTone(value, scale)}`}>
                                    {formatGrade(a.grade.score)}
                                    <span className="font-normal text-slate-400">/{formatGrade(a.grade.max_score, 0)}</span>
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">Sem nota</span>
                                )
                              ) : (
                                days !== null && (
                                  <span
                                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                      soon ? "bg-aurora-50 text-eletrico" : past ? "bg-slate-100 text-slate-400" : "bg-slate-100 text-slate-600"
                                    }`}
                                  >
                                    {whenLabel(days)}
                                  </span>
                                )
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="mt-auto border-t border-slate-100 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setAssessmentDraft({ subjectId: subject.id, assessment: null })}
                      className={`${buttonStyles.ghost} text-eletrico hover:text-eletrico-escuro`}
                    >
                      <Icon name="plus" size={16} /> Adicionar teste ou exame
                    </button>
                  </div>
                </section>
              );
            })}
          </div>

          {showGrades && (
            <p className="text-xs text-slate-500">
              A média de cada disciplina é ponderada pelo peso das avaliações já com nota, na escala de 0 a {scale}.
            </p>
          )}
        </>
      )}

      <SubjectModal
        key={editingSubject === "new" ? "subject-new" : editingSubject?.id ?? "subject-closed"}
        subject={editingSubject}
        onClose={() => setEditingSubject(null)}
      />
      <AssessmentModal
        key={assessmentDraft ? assessmentDraft.assessment?.id ?? `assessment-new-${assessmentDraft.subjectId}` : "assessment-closed"}
        draft={assessmentDraft}
        subjects={subjects}
        scale={scale}
        showGrades={showGrades}
        onClose={() => setAssessmentDraft(null)}
      />
    </>
  );
}

function SubjectModal({ subject, onClose }: { subject: Subject | "new" | null; onClose: () => void }) {
  const existing = subject && subject !== "new" ? subject : null;
  const [name, setName] = useState(existing?.name ?? "");
  const [teacher, setTeacher] = useState(existing?.teacher_name ?? "");
  const [color, setColor] = useState<string>(
    existing?.color && (SUBJECT_COLORS as readonly string[]).includes(existing.color) ? existing.color : SUBJECT_COLORS[0]
  );
  const save = useAction();
  const remove = useAction();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return save.setError("Indica o nome da disciplina.");
    save.run(() => saveSubject({ id: existing?.id, name, color, teacher_name: teacher }), onClose);
  }

  return (
    <Modal
      open={subject !== null}
      onClose={onClose}
      title={existing ? "Editar disciplina" : "Nova disciplina"}
      footer={
        <>
          {existing && (
            <DeleteButton
              label="Apagar disciplina"
              pending={remove.pending}
              onConfirm={() => remove.run(() => deleteSubject(existing.id), onClose)}
            />
          )}
          <button type="button" onClick={onClose} className={buttonStyles.secondary}>
            Cancelar
          </button>
          <button type="submit" form="subject-form" disabled={save.pending} className={buttonStyles.primary}>
            {save.pending && <Spinner />}
            {existing ? "Guardar" : "Criar disciplina"}
          </button>
        </>
      }
    >
      <form id="subject-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError>{save.error || remove.error}</FormError>
        <Field label="Nome" htmlFor="subject-name">
          <Input
            id="subject-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Cálculo II"
            maxLength={120}
            autoFocus
          />
        </Field>
        <Field label="Professor (opcional)" htmlFor="subject-teacher">
          <Input
            id="subject-teacher"
            value={teacher}
            onChange={(e) => setTeacher(e.target.value)}
            placeholder="Ex.: Prof. Manuel Santos"
            maxLength={120}
          />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Cor</legend>
          <div className="flex flex-wrap gap-2">
            {SUBJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Cor ${c}`}
                aria-pressed={color === c}
                className={`h-8 w-8 rounded-full ring-offset-2 transition ${color === c ? "ring-2 ring-noite" : "hover:scale-110"}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </fieldset>
        {existing && (
          <p className="text-xs text-slate-500">
            Apagar a disciplina apaga também as suas avaliações e notas. As tarefas e eventos ficam sem disciplina.
          </p>
        )}
      </form>
    </Modal>
  );
}

function AssessmentModal({
  draft,
  subjects,
  scale,
  showGrades,
  onClose,
}: {
  draft: AssessmentDraft | null;
  subjects: Subject[];
  scale: number;
  /** Com as notas escondidas, o peso e a nota ficam num bloco opcional fechado. */
  showGrades: boolean;
  onClose: () => void;
}) {
  const existing = draft?.assessment ?? null;
  const [subjectId, setSubjectId] = useState(draft?.subjectId ?? "");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [type, setType] = useState<AssessmentType>(
    isKeyOf(ASSESSMENT_TYPES, existing?.assessment_type) ? existing.assessment_type : "test"
  );
  const [date, setDate] = useState(existing?.assessment_date ?? "");
  const [weight, setWeight] = useState(String(existing?.weight ?? 1));
  const [score, setScore] = useState(existing?.grade ? String(existing.grade.score) : "");
  const [maxScore, setMaxScore] = useState(String(existing?.grade?.max_score ?? scale));
  const [feedback, setFeedback] = useState(existing?.grade?.feedback ?? "");
  const [gradeOpen, setGradeOpen] = useState(showGrades || Boolean(existing?.grade));
  const save = useAction();
  const remove = useAction();

  const num = (v: string) => Number(v.replace(",", "."));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return save.setError("Indica o nome da avaliação.");
    save.run(
      () =>
        saveAssessment({
          id: existing?.id,
          subject_id: subjectId,
          title,
          assessment_type: type,
          assessment_date: date || null,
          weight: num(weight),
          score: score.trim() === "" ? null : num(score),
          max_score: num(maxScore),
          feedback,
        }),
      onClose
    );
  }

  const subject = subjects.find((s) => s.id === subjectId);

  return (
    <Modal
      open={draft !== null}
      onClose={onClose}
      title={existing ? "Editar teste ou exame" : "Novo teste ou exame"}
      description={subject ? subject.name : undefined}
      footer={
        <>
          {existing && (
            <DeleteButton pending={remove.pending} onConfirm={() => remove.run(() => deleteAssessment(existing.id), onClose)} />
          )}
          <button type="button" onClick={onClose} className={buttonStyles.secondary}>
            Cancelar
          </button>
          <button type="submit" form="assessment-form" disabled={save.pending} className={buttonStyles.primary}>
            {save.pending && <Spinner />}
            {existing ? "Guardar" : "Adicionar"}
          </button>
        </>
      }
    >
      <form id="assessment-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError>{save.error || remove.error}</FormError>

        <Field label="Nome" htmlFor="as-title">
          <Input
            id="as-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: 1.º Teste"
            maxLength={120}
            autoFocus
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Disciplina" htmlFor="as-subject">
            <Select id="as-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tipo" htmlFor="as-type">
            <Select id="as-type" value={type} onChange={(e) => setType(e.target.value as AssessmentType)}>
              {Object.entries(ASSESSMENT_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Data" htmlFor="as-date" hint="A AULORA AI usa esta data para planear o teu estudo.">
          <Input id="as-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>

        {!gradeOpen ? (
          <button
            type="button"
            onClick={() => setGradeOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-eletrico hover:underline"
          >
            <Icon name="plus" size={14} /> Registar nota e peso (opcional)
          </button>
        ) : (
        <div className="rounded-xl bg-nevoa p-4">
          <Field label="Peso" htmlFor="as-weight" hint="Ex.: 1, 2 ou 40 (%). Só conta para a média." className="mb-3">
            <Input id="as-weight" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </Field>
          <p className="text-sm font-medium">Nota</p>
          <p className="mt-0.5 text-xs text-slate-500">Deixa em branco se ainda não tens a nota.</p>
          <div className="mt-3 flex items-end gap-3">
            <Field label="Obtida" htmlFor="as-score" className="flex-1">
              <Input
                id="as-score"
                inputMode="decimal"
                value={score}
                onChange={(e) => setScore(e.target.value)}
                placeholder="—"
              />
            </Field>
            <span className="pb-3 text-slate-400">/</span>
            <Field label="Máxima" htmlFor="as-max" className="flex-1">
              <Input id="as-max" inputMode="decimal" value={maxScore} onChange={(e) => setMaxScore(e.target.value)} />
            </Field>
          </div>
          {score.trim() !== "" && (
            <Field label="Comentário (opcional)" htmlFor="as-feedback" className="mt-3">
              <Textarea
                id="as-feedback"
                rows={2}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                maxLength={1000}
              />
            </Field>
          )}
        </div>
        )}
      </form>
    </Modal>
  );
}
