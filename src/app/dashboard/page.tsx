import Link from "next/link";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { APP_MODULES as MODULES } from "@/components/dashboard/modules";
import { Icon, type IconName } from "@/components/ui/Icon";
import { getAssessments, getEvents, getGradingScale, getSubjects, getTasks } from "@/lib/academic/queries";
import { dayKey, dueLabel, formatTime } from "@/lib/academic/format";
import { formatGrade, overallAverage, subjectAverage } from "@/lib/academic/grades";
import { SYMBOL_PATHS } from "@/components/ui/Logo";

function getGreeting() {
  const hour = Number(
    new Intl.DateTimeFormat("pt-PT", {
      hour: "numeric",
      hour12: false,
      timeZone: "Africa/Luanda",
    }).format(new Date())
  );

  if (hour < 12) return "Bom dia";
  if (hour < 19) return "Boa tarde";
  return "Boa noite";
}

function StatCard({
  href,
  icon,
  label,
  value,
  suffix,
  detail,
  alert = false,
}: {
  href: string;
  icon: IconName;
  label: string;
  value: string;
  suffix?: string;
  detail: string;
  alert?: boolean;
}) {
  return (
    <Link href={href} className="group rounded-2xl bg-white p-5 ring-1 ring-slate-200 transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:ring-eletrico">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-aurora-50 text-eletrico">
          <Icon name={icon} size={16} />
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-semibold tracking-tight">
        {value}
        {suffix && <span className="ml-1 text-base font-medium text-slate-400">{suffix}</span>}
      </p>
      <p className={`mt-1 text-xs ${alert ? "font-medium text-red-600" : "text-slate-500"}`}>{detail}</p>
    </Link>
  );
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  // A saudação depende da hora atual: calcula-se só no pedido, nunca no prerender.
  await connection();
  const greeting = getGreeting();

  const todayKey = dayKey(new Date());
  // Luanda é UTC+1 todo o ano.
  const todayStart = new Date(`${todayKey}T00:00:00+01:00`);
  const tomorrowStart = new Date(todayStart.getTime() + 86_400_000);
  const weekAhead = new Date(todayStart.getTime() + 8 * 86_400_000);

  const [tasks, subjects, assessments, todayEvents, scale] = await Promise.all([
    getTasks(),
    getSubjects(),
    getAssessments(),
    getEvents(todayStart.toISOString(), tomorrowStart.toISOString()),
    getGradingScale(),
  ]);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const openTasks = tasks.filter((t) => t.status !== "completed");
  const overdue = openTasks.filter((t) => t.due_date && dayKey(t.due_date) < todayKey);
  const upcoming = openTasks
    .filter((t) => t.due_date && new Date(t.due_date) < weekAhead)
    .sort((x, y) => x.due_date!.localeCompare(y.due_date!))
    .slice(0, 6);
  const overall = overallAverage(
    subjects.map((s) => subjectAverage(assessments.filter((a) => a.subject_id === s.id), scale))
  );

  return (
    <>
      {/* BOAS-VINDAS */}
      <div className="relative overflow-hidden rounded-3xl bg-noite p-7 text-white md:p-10">
        <div className="relative z-10 max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-eletrico-claro">
            O teu espaço académico
          </p>

          <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
            {greeting}, {user.displayName}!<br />
            Aprende mais. Organiza melhor.
          </h1>

          <p className="mt-4 max-w-md text-sm leading-6 text-slate-300">
            Tudo o que precisas para gerir a tua vida académica, num único lugar.
          </p>

          <Link
            href="/dashboard/planner"
            className="group mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-noite transition hover:bg-nevoa"
          >
            Abrir o Planner
            <Icon name="arrowRight" size={16} className="transition group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* Símbolo em grande, como no website da identidade */}
        <svg
          aria-hidden
          viewBox="0 0 64 67"
          className="pointer-events-none absolute -bottom-2 right-8 hidden h-56 w-auto md:block"
        >
          <path d={SYMBOL_PATHS.a} fill="#13285A" />
          <path d={SYMBOL_PATHS.sun} fill="#2F6BFF" />
        </svg>
      </div>

      {/* RESUMO */}
      <div className="stagger grid gap-4 sm:grid-cols-3">
        <StatCard
          href="/dashboard/tasks"
          icon="tasks"
          label="Tarefas por fazer"
          value={String(openTasks.length)}
          detail={overdue.length ? `${overdue.length} em atraso` : "Nenhuma em atraso"}
          alert={overdue.length > 0}
        />
        <StatCard
          href="/dashboard/grades"
          icon="chart"
          label="Média geral"
          value={formatGrade(overall)}
          suffix={`/${scale}`}
          detail={subjects.length ? `${subjects.length} disciplinas` : "Adiciona disciplinas"}
        />
        <StatCard
          href="/dashboard/planner"
          icon="calendar"
          label="Hoje"
          value={String(todayEvents.length)}
          detail={todayEvents.length === 1 ? "evento na agenda" : "eventos na agenda"}
        />
      </div>

      {/* PRAZOS E AGENDA */}
      <div className="stagger grid gap-5 lg:grid-cols-5">
        <section className="rounded-2xl bg-white ring-1 ring-slate-200 lg:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold">Próximos prazos</h2>
            <Link href="/dashboard/tasks" className="text-sm font-medium text-eletrico hover:underline">
              Ver tarefas
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              Sem prazos nos próximos 7 dias.{" "}
              <Link href="/dashboard/tasks" className="font-medium text-eletrico hover:underline">
                Criar tarefa
              </Link>
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((t) => {
                const due = dueLabel(t.due_date!, todayKey);
                const subject = t.subject_id ? subjectMap.get(t.subject_id) : undefined;
                return (
                  <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                    <span
                      aria-hidden
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: subject?.color ?? "#CBD5E1" }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.title}</p>
                      {subject && <p className="truncate text-xs text-slate-500">{subject.name}</p>}
                    </div>
                    <span
                      className={`shrink-0 text-xs font-medium ${
                        due.tone === "overdue" ? "text-red-600" : due.tone === "today" ? "text-eletrico" : "text-slate-500"
                      }`}
                    >
                      {due.text}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-2xl bg-white ring-1 ring-slate-200 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold">Agenda de hoje</h2>
            <Link href="/dashboard/planner" className="text-sm font-medium text-eletrico hover:underline">
              Abrir planner
            </Link>
          </div>
          {todayEvents.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">Nada marcado para hoje.</p>
          ) : (
            <ul className="space-y-2 p-3">
              {todayEvents.map((e) => {
                const subject = e.subject_id ? subjectMap.get(e.subject_id) : undefined;
                return (
                  <li
                    key={e.id}
                    className="rounded-xl bg-nevoa px-3.5 py-2.5"
                    style={{ borderLeft: `3px solid ${subject?.color ?? "#CBD5E1"}` }}
                  >
                    <p className="text-xs font-medium tabular-nums text-slate-500">
                      {formatTime(e.start_at)}
                      {e.end_at && ` – ${formatTime(e.end_at)}`}
                      {e.location && ` · ${e.location}`}
                    </p>
                    <p className="mt-0.5 text-sm font-medium">{e.title}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* MÓDULOS */}
      <div>
        <h2 className="mb-4 text-lg font-semibold">O teu workspace</h2>
        <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {MODULES.map((module) => (
            <Link
              key={module.name}
              href={module.href}
              className="group flex items-start gap-4 rounded-2xl bg-white p-4 ring-1 ring-slate-200 transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:ring-eletrico"
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${module.color}`}>
                <Icon name={module.icon} size={20} />
              </span>
              <span className="min-w-0">
                <span className="block font-display font-semibold">{module.name}</span>
                <span className="mt-0.5 block text-xs leading-5 text-slate-500">{module.description}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>

      <footer className="border-t border-slate-200 pt-6 text-center text-xs text-slate-400">
        © 2026 AULORA. Aprende, organiza e evolui.
      </footer>
    </>
  );
}
