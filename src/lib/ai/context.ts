import "server-only";
import { getAssessments, getEvents, getGradingScale, getSubjects, getTasks } from "@/lib/academic/queries";
import { EVENT_TYPES, TASK_PRIORITY, isKeyOf } from "@/lib/academic/constants";
import { dayKey, formatKeyDayMonth, formatKeyWeekday, formatLongDate, formatTime, isEndOfDay } from "@/lib/academic/format";
import { formatGrade, normalize, subjectAverage } from "@/lib/academic/grades";

/**
 * Resumo compacto dos dados académicos do estudante, enviado à AULORA AI em cada pergunta.
 * Lê através do RLS (só os dados do próprio estudante) e limita o tamanho para controlar custos.
 */
export async function buildAcademicContext(displayName: string): Promise<string> {
  const now = new Date();
  const todayKey = dayKey(now);
  const todayStart = new Date(`${todayKey}T00:00:00+01:00`);
  const weekAhead = new Date(todayStart.getTime() + 8 * 86_400_000);

  const [subjects, assessments, tasks, events, scale] = await Promise.all([
    getSubjects(),
    getAssessments(),
    getTasks(),
    getEvents(todayStart.toISOString(), weekAhead.toISOString()),
    getGradingScale(),
  ]);

  const lines: string[] = [];
  lines.push(`Estudante: ${displayName}`);
  lines.push(`Hoje: ${formatLongDate(now)} (${todayKey}), ${formatTime(now.toISOString())}, fuso de Luanda.`);
  lines.push(`Escala de notas: 0 a ${scale}.`);

  // Disciplinas e notas
  if (subjects.length === 0) {
    lines.push("\nDisciplinas: nenhuma registada ainda.");
  } else {
    lines.push("\nDisciplinas e avaliações:");
    for (const s of subjects.slice(0, 15)) {
      const list = assessments.filter((a) => a.subject_id === s.id);
      const avg = subjectAverage(list, scale);
      lines.push(`- ${s.name}${s.teacher_name ? ` (prof. ${s.teacher_name})` : ""}: média ${formatGrade(avg)}`);
      for (const a of list.slice(0, 8)) {
        const grade = a.grade
          ? `${formatGrade(a.grade.score)}/${formatGrade(a.grade.max_score, 0)} (=${formatGrade(normalize(a.grade.score, a.grade.max_score, scale))})`
          : "sem nota";
        const date = a.assessment_date ? `, ${formatKeyDayMonth(a.assessment_date)}` : "";
        lines.push(`  · ${a.title}${date}, peso ${formatGrade(a.weight, 0)}: ${grade}`);
      }
    }
  }

  // Tarefas por fazer
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const open = tasks.filter((t) => t.status !== "completed");
  if (open.length === 0) {
    lines.push("\nTarefas por fazer: nenhuma.");
  } else {
    lines.push(`\nTarefas por fazer (${open.length}):`);
    for (const t of open.slice(0, 20)) {
      let due = "sem prazo";
      if (t.due_date) {
        const k = dayKey(t.due_date);
        const late = k < todayKey ? " — EM ATRASO" : "";
        due = `prazo ${formatKeyWeekday(k)} ${formatKeyDayMonth(k)}${isEndOfDay(t.due_date) ? "" : ` ${formatTime(t.due_date)}`}${late}`;
      }
      const priority = isKeyOf(TASK_PRIORITY, t.priority) ? `prioridade ${TASK_PRIORITY[t.priority].toLowerCase()}` : "";
      const subj = t.subject_id ? subjectName.get(t.subject_id) : null;
      lines.push(`- ${t.title}${subj ? ` [${subj}]` : ""}: ${[due, priority, t.status === "in_progress" ? "em curso" : ""].filter(Boolean).join(", ")}`);
    }
  }

  // Agenda dos próximos 7 dias
  if (events.length === 0) {
    lines.push("\nAgenda dos próximos 7 dias: vazia.");
  } else {
    lines.push("\nAgenda dos próximos 7 dias:");
    for (const e of events.slice(0, 25)) {
      const k = dayKey(e.start_at);
      const type = isKeyOf(EVENT_TYPES, e.event_type) ? EVENT_TYPES[e.event_type] : "Evento";
      const subj = e.subject_id ? subjectName.get(e.subject_id) : null;
      lines.push(
        `- ${formatKeyWeekday(k)} ${formatKeyDayMonth(k)} ${formatTime(e.start_at)}${e.end_at ? `–${formatTime(e.end_at)}` : ""}: ${type} — ${e.title}${subj ? ` [${subj}]` : ""}${e.location ? ` (${e.location})` : ""}`
      );
    }
  }

  return lines.join("\n");
}
