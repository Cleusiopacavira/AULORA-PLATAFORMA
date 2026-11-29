import Link from "next/link";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { Icon, type IconName } from "@/components/ui/Icon";
import { getAssessments, getEvents, getSubjects, getTasks } from "@/lib/academic/queries";
import { addDays, dayKey, dueLabel, formatKeyDayMonth, formatKeyWeekday, formatTime, keyToDate, startOfWeek } from "@/lib/academic/format";
import { SYMBOL_PATHS } from "@/components/ui/Logo";
import { getDueCount } from "@/lib/review/queries";
import { DEMO_STATS } from "@/lib/review/demo";

function getGreeting() {
  const hour = Number(
    new Intl.DateTimeFormat("pt-PT", { hour: "numeric", hour12: false, timeZone: "Africa/Luanda" }).format(new Date())
  );
  if (hour < 12) return "Bom dia";
  if (hour < 19) return "Boa tarde";
  return "Boa noite";
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function StatCard({
  href,
  icon,
  label,
  value,
  suffix,
  detail,
  tone = "default",
}: {
  href: string;
  icon: IconName;
  label: string;
  value: string;
  suffix?: string;
  detail: string;
  tone?: "default" | "alert" | "accent";
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(11,27,63,0.08)] hover:ring-eletrico/40"
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
            tone === "alert" ? "bg-red-50 text-red-600" : "bg-aurora-50 text-eletrico"
          }`}
        >
          <Icon name={icon} size={17} />
        </span>
      </div>
      <p className="mt-4 font-display text-3xl font-semibold tracking-tight">
        {value}
        {suffix && <span className="ml-1 text-base font-medium text-slate-400">{suffix}</span>}
      </p>
      <p className={`mt-1 text-xs ${tone === "alert" ? "font-medium text-red-600" : tone === "accent" ? "font-medium text-eletrico" : "text-slate-500"}`}>
        {detail}
      </p>
    </Link>
  );
}

function SectionCard({ title, href, linkLabel, children, className = "" }: { title: string; href: string; linkLabel: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col rounded-2xl bg-white ring-1 ring-slate-200/80 ${className}`}>
      <div className="flex items-center justify-between px-5 pb-2 pt-5">
        <h2 className="text-base font-semibold">{title}</h2>
        <Link href={href} className="group inline-flex items-center gap-1 text-sm font-medium text-eletrico">
          {linkLabel}
          <Icon name="arrowRight" size={14} className="transition group-hover:translate-x-0.5" />
        </Link>
      </div>
      {children}
    </section>
  );
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  // A saudação e as datas dependem da hora atual: calculam-se só no pedido, nunca no prerender.
  await connection();
  const greeting = getGreeting();
  const firstName = user.displayName.split(" ")[0] || "Estudante";

  const todayKey = dayKey(new Date());
  const weekStart = startOfWeek(todayKey);
  // Luanda é UTC+1 todo o ano.
  const isoAt = (key: string) => new Date(`${key}T00:00:00+01:00`).toISOString();

  const [tasks, subjects, assessments, weekEvents, dueCards] = await Promise.all([
    getTasks(),
    getSubjects(),
    getAssessments(),
    getEvents(isoAt(weekStart), isoAt(addDays(weekStart, 7))),
    user.preview ? DEMO_STATS.dueNow : getDueCount(new Date()),
  ]);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const openTasks = tasks.filter((t) => t.status !== "completed");
  const overdue = openTasks.filter((t) => t.due_date && dayKey(t.due_date) < todayKey);
  const weekEndKey = addDays(todayKey, 7);
  const upcoming = openTasks
    .filter((t) => t.due_date && dayKey(t.due_date) < weekEndKey)
    .sort((x, y) => x.due_date!.localeCompare(y.due_date!))
    .slice(0, 6);
  const dueThisWeek = upcoming.filter((t) => dayKey(t.due_date!) >= todayKey).length;
  const todayEvents = weekEvents.filter((e) => dayKey(e.start_at) === todayKey);
  const futureAssessments = assessments
    .filter((a) => a.assessment_date && a.assessment_date >= todayKey && !a.grade)
    .sort((x, y) => x.assessment_date!.localeCompare(y.assessment_date!));
  const nextAssessment = futureAssessments[0];
  const upcomingAssessments = futureAssessments.length;
  const daysTo = (key: string) => Math.round((keyToDate(key).getTime() - keyToDate(todayKey).getTime()) / 86_400_000);

  // Resumo do dia em linguagem natural, só com dados reais.
  const summary: string[] = [];
  if (overdue.length) summary.push(`${plural(overdue.length, "tarefa", "tarefas")} em atraso`);
  if (dueThisWeek) summary.push(`${plural(dueThisWeek, "prazo", "prazos")} nos próximos 7 dias`);
  if (todayEvents.length) summary.push(`${plural(todayEvents.length, "evento", "eventos")} hoje`);
  let summaryText = summary.length ? `Tens ${summary.join(", ").replace(/, ([^,]*)$/, " e $1")}.` : "Não tens prazos nem eventos marcados para os próximos dias.";
  if (nextAssessment) {
    const d = daysTo(nextAssessment.assessment_date!);
    const subj = subjectMap.get(nextAssessment.subject_id)?.name;
    summaryText += ` ${nextAssessment.title}${subj ? ` de ${subj}` : ""} é ${d === 0 ? "hoje" : d === 1 ? "amanhã" : `daqui a ${d} dias`}.`;
  }

  // Semana atual (segunda a domingo).
  const week = Array.from({ length: 7 }, (_, i) => {
    const key = addDays(weekStart, i);
    return {
      key,
      events: weekEvents.filter((e) => dayKey(e.start_at) === key).length,
      tasks: openTasks.filter((t) => t.due_date && dayKey(t.due_date) === key).length,
    };
  });

  return (
    <>
      {/* BOAS-VINDAS */}
      <section className="relative isolate overflow-hidden rounded-3xl bg-noite px-6 py-7 text-white md:px-9 md:py-8">
        <svg aria-hidden viewBox="0 0 64 67" className="pointer-events-none absolute -bottom-3 right-6 -z-10 hidden h-44 w-auto md:block">
          <path d={SYMBOL_PATHS.a} fill="#13285A" />
          <path d={SYMBOL_PATHS.sun} fill="#2F6BFF" />
        </svg>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-eletrico-claro">{greeting}</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">Olá, {firstName}.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">{summaryText}</p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link
            href="/dashboard/ai"
            className="group inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white transition hover:bg-eletrico-claro"
          >
            <Icon name="sparkles" size={16} />
            Pedir um plano de estudo
          </Link>
          <Link
            href="/dashboard/kamba"
            className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/10"
          >
            <Icon name="camera" size={16} />
            Foto ao quadro
          </Link>
          <Link
            href="/dashboard/tasks"
            className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/10"
          >
            <Icon name="plus" size={16} />
            Nova tarefa
          </Link>
        </div>
      </section>

      {/* INDICADORES */}
      <div className="stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          href="/dashboard/tasks"
          icon="tasks"
          label="Por fazer"
          value={String(openTasks.length)}
          detail={overdue.length ? `${overdue.length} em atraso` : "Nenhuma em atraso"}
          tone={overdue.length ? "alert" : "default"}
        />
        <StatCard
          href="/dashboard/subjects"
          icon="book"
          label="Disciplinas"
          value={String(subjects.length)}
          detail={upcomingAssessments ? plural(upcomingAssessments, "teste/exame marcado", "testes/exames marcados") : "Sem testes marcados"}
        />
        <StatCard
          href={dueCards ? "/dashboard/review/study" : "/dashboard/review"}
          icon="cards"
          label="Para rever"
          value={String(dueCards)}
          detail={dueCards ? (dueCards === 1 ? "cartão à tua espera" : "cartões à tua espera") : "Revisão em dia"}
          tone={dueCards ? "accent" : "default"}
        />
        <StatCard
          href="/dashboard/subjects"
          icon="clock"
          label="Próxima avaliação"
          value={nextAssessment ? String(daysTo(nextAssessment.assessment_date!)) : "—"}
          suffix={nextAssessment ? (daysTo(nextAssessment.assessment_date!) === 1 ? "dia" : "dias") : undefined}
          detail={nextAssessment ? nextAssessment.title : "Nenhuma marcada"}
          tone={nextAssessment && daysTo(nextAssessment.assessment_date!) <= 3 ? "accent" : "default"}
        />
      </div>

      {/* ESTA SEMANA */}
      <SectionCard title="Esta semana" href={`/dashboard/planner?semana=${weekStart}`} linkLabel="Abrir o Planner">
        <ol className="grid grid-cols-7 gap-1.5 px-3 pb-4 pt-2 sm:gap-2 sm:px-5 sm:pb-5">
          {week.map((d) => {
            const isToday = d.key === todayKey;
            const past = d.key < todayKey;
            return (
              <li key={d.key}>
                <Link
                  href={`/dashboard/planner?semana=${weekStart}`}
                  aria-label={`${formatKeyWeekday(d.key)} ${formatKeyDayMonth(d.key)}: ${plural(d.events, "evento", "eventos")}, ${plural(d.tasks, "prazo", "prazos")}`}
                  className={`flex flex-col items-center rounded-xl px-1 py-3 transition ${
                    isToday ? "bg-eletrico text-white shadow-md shadow-eletrico/25" : past ? "text-slate-400 hover:bg-nevoa" : "hover:bg-nevoa"
                  }`}
                >
                  <span className={`text-[11px] font-medium uppercase ${isToday ? "text-white/80" : "text-slate-400"}`}>
                    {formatKeyWeekday(d.key).slice(0, 3)}
                  </span>
                  <span className="mt-1 font-display text-lg font-semibold">{Number(d.key.slice(8))}</span>
                  <span className="mt-2 flex h-1.5 items-center gap-1" aria-hidden>
                    {d.events > 0 && <span className={`h-1.5 w-1.5 rounded-full ${isToday ? "bg-white" : "bg-eletrico"}`} />}
                    {d.tasks > 0 && <span className={`h-1.5 w-1.5 rounded-full ${isToday ? "bg-white/60" : "bg-noite"}`} />}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
        <div className="flex gap-4 border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-eletrico" /> Eventos</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-noite" /> Prazos</span>
        </div>
      </SectionCard>

      {/* PRAZOS E AGENDA */}
      <div className="stagger grid gap-5 lg:grid-cols-5">
        <SectionCard title="Próximos prazos" href="/dashboard/tasks" linkLabel="Ver tarefas" className="lg:col-span-3">
          {upcoming.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-aurora-50 text-eletrico">
                <Icon name="check" size={18} />
              </span>
              <p className="mt-3 text-sm font-medium">Sem prazos nos próximos 7 dias</p>
              <Link href="/dashboard/tasks" className="mt-1 text-sm font-medium text-eletrico hover:underline">
                Criar tarefa
              </Link>
            </div>
          ) : (
            <ul className="px-2 pb-3">
              {upcoming.map((t) => {
                const due = dueLabel(t.due_date!, todayKey);
                const subject = t.subject_id ? subjectMap.get(t.subject_id) : undefined;
                return (
                  <li key={t.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-nevoa">
                    <span aria-hidden className="h-8 w-1 shrink-0 rounded-full" style={{ backgroundColor: subject?.color ?? "#CBD5E1" }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.title}</p>
                      {subject && <p className="truncate text-xs text-slate-500">{subject.name}</p>}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                        due.tone === "overdue"
                          ? "bg-red-50 text-red-600"
                          : due.tone === "today"
                            ? "bg-aurora-50 text-eletrico"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {due.text}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Agenda de hoje" href="/dashboard/planner" linkLabel="Planner" className="lg:col-span-2">
          {todayEvents.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-aurora-50 text-eletrico">
                <Icon name="calendar" size={18} />
              </span>
              <p className="mt-3 text-sm font-medium">Nada marcado para hoje</p>
              <Link href="/dashboard/planner" className="mt-1 text-sm font-medium text-eletrico hover:underline">
                Adicionar evento
              </Link>
            </div>
          ) : (
            <ol className="relative mx-5 mb-5 mt-2 space-y-3 border-l border-slate-200 pl-5">
              {todayEvents.map((e) => {
                const subject = e.subject_id ? subjectMap.get(e.subject_id) : undefined;
                return (
                  <li key={e.id} className="relative">
                    <span
                      aria-hidden
                      className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white"
                      style={{ backgroundColor: subject?.color ?? "#2F6BFF" }}
                    />
                    <p className="text-xs font-medium tabular-nums text-slate-500">
                      {formatTime(e.start_at)}
                      {e.end_at && ` – ${formatTime(e.end_at)}`}
                      {e.location && ` · ${e.location}`}
                    </p>
                    <p className="mt-0.5 text-sm font-medium">{e.title}</p>
                  </li>
                );
              })}
            </ol>
          )}
        </SectionCard>
      </div>
    </>
  );
}
