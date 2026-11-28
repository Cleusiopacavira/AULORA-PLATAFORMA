import "server-only";
import { getAssessments, getEvents, getGradingScale, getSubjects, getTasks } from "@/lib/academic/queries";
import { EVENT_TYPES, TASK_PRIORITY, isKeyOf } from "@/lib/academic/constants";
import { addDays, dayKey, formatKeyDayMonth, formatKeyWeekday, formatLongDate, formatTime, isEndOfDay } from "@/lib/academic/format";
import { formatGrade, normalize, requiredGrade, subjectAverage } from "@/lib/academic/grades";

/**
 * Resumo compacto dos dados académicos do estudante, enviado à AULORA AI em cada pergunta.
 * Lê através do RLS (só os dados do próprio estudante) e limita o tamanho para controlar custos.
 */
export async function buildAcademicContext(displayName: string): Promise<string> {
  const now = new Date();
  const todayKey = dayKey(now);
  const todayStart = new Date(`${todayKey}T00:00:00+01:00`);
  // Agenda de 14 dias: dá margem para planear até aos exames.
  const agendaEnd = new Date(todayStart.getTime() + 15 * 86_400_000);

  const [subjects, assessments, tasks, events, scale] = await Promise.all([
    getSubjects(),
    getAssessments(),
    getTasks(),
    getEvents(todayStart.toISOString(), agendaEnd.toISOString()),
    getGradingScale(),
  ]);

  const lines: string[] = [];
  lines.push(`Estudante: ${displayName}`);
  lines.push(`Hoje: ${formatLongDate(now)} (${todayKey}), ${formatTime(now.toISOString())}, fuso de Luanda.`);
  lines.push(`Escala de notas: 0 a ${scale}.`);
  lines.push(
    "Média de cada disciplina = média ponderada (pelos pesos) só das avaliações que já têm nota; avaliações sem nota não contam. " +
      "Média depois de uma nova nota = (soma de nota×peso das avaliações com nota + nova nota×peso dela) / (soma desses pesos)."
  );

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

  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));

  // Próximas avaliações (30 dias), da mais próxima para a mais distante
  const horizon = addDays(todayKey, 30);
  const upcoming = assessments
    .filter((a) => a.assessment_date && a.assessment_date >= todayKey && a.assessment_date <= horizon && !a.grade)
    .sort((x, y) => x.assessment_date!.localeCompare(y.assessment_date!))
    .slice(0, 12);
  if (upcoming.length) {
    lines.push("\nPróximas avaliações (30 dias):");
    for (const a of upcoming) {
      const k = a.assessment_date!;
      const days = Math.round((Date.parse(k) - Date.parse(todayKey)) / 86_400_000);
      const when = days === 0 ? "HOJE" : days === 1 ? "amanhã" : `daqui a ${days} dias`;
      const subj = subjectName.get(a.subject_id);
      // Conta feita aqui (e não pelo modelo): nota necessária para a disciplina chegar à positiva.
      const pass = scale / 2;
      const need = requiredGrade(
        assessments.filter((x) => x.subject_id === a.subject_id),
        a.weight,
        pass,
        scale
      );
      const needText =
        need === null
          ? ""
          : need <= 0
            ? `; a média da disciplina já fica positiva qualquer que seja a nota`
            : need > scale
              ? `; mesmo com ${scale} a média não chega a ${formatGrade(pass)} só com esta avaliação`
              : `; para a média da disciplina chegar a ${formatGrade(pass)} precisa de ${formatGrade(Math.ceil(need * 10 - 1e-9) / 10)} nesta avaliação`;
      lines.push(
        `- ${formatKeyWeekday(k)} ${formatKeyDayMonth(k)} (${when}): ${a.title}${subj ? ` [${subj}]` : ""}, peso ${formatGrade(a.weight, 0)}${needText}`
      );
    }
  }

  // Tarefas por fazer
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

  // Agenda dos próximos 14 dias
  if (events.length === 0) {
    lines.push("\nAgenda dos próximos 14 dias: vazia (sem aulas nem eventos registados no Planner).");
  } else {
    lines.push("\nAgenda dos próximos 14 dias:");
    for (const e of events.slice(0, 40)) {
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
