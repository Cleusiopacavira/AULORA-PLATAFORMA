import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin/access";
import { getActivationFunnel, getAdminStats, getAiMessagesByDay, getSignupsByDay, getTopInstitutions, listUsers } from "@/lib/admin/queries";
import { DEMO_FUNNEL, DEMO_INSTITUTIONS, DEMO_STATS, demoAiByDay, demoSignups, demoUsers } from "@/lib/admin/demo";
import { DailyBarChart } from "@/components/admin/DailyBarChart";
import { Card, ErrorState, KpiCard, UserBadges, initials, number, percent, relativeTime } from "@/components/admin/ui";
import { Icon, type IconName } from "@/components/ui/Icon";
import { getRetention } from "@/lib/admin/modules";

/** Visão geral anterior: usada enquanto o SQL 18 não foi executado. */
export async function LegacyOverview() {
  const access = await requireAdmin();
  if (access.status !== "ok") return null;
  await connection();
  const now = new Date();

  const [statsRes, signupsRes, recentRes, funnelRes, instRes, aiRes] = access.preview
    ? [
        { data: DEMO_STATS, error: null },
        { data: demoSignups(now), error: null },
        { data: demoUsers(now).slice(0, 5), error: null },
        { data: DEMO_FUNNEL, error: null },
        { data: DEMO_INSTITUTIONS, error: null },
        { data: demoAiByDay(now), error: null },
      ]
    : await Promise.all([
        getAdminStats(),
        getSignupsByDay(30),
        listUsers({ limit: 5 }),
        getActivationFunnel(),
        getTopInstitutions(6),
        getAiMessagesByDay(30),
      ]);
  // Ativos = dias com atividade registada (SQL 15). O "último login" do Supabase só muda quando
  // alguém volta a fazer login, por isso não conta quem mantém a sessão aberta.
  const retention = access.preview ? null : (await getRetention()).data;

  if (!statsRes.data || !signupsRes.data) {
    return <ErrorState message="Não foi possível carregar as estatísticas. Tenta recarregar a página." />;
  }
  const s = statsRes.data;
  const signups = signupsRes.data.map((d) => ({ day: d.day, value: d.signups }));
  const total30 = signups.reduce((a, d) => a + d.value, 0);
  const recent = recentRes.data ?? [];
  const funnel = funnelRes.data; // null se o SQL 05 ainda não foi executado
  const institutions = instRes.data ?? [];
  const ai = aiRes.data;
  const aiTotal = ai?.reduce((a, d) => a + d.value, 0) ?? 0;

  const usage: { icon: IconName; label: string; value: number | null; detail?: string }[] = [
    { icon: "book", label: "Disciplinas", value: s.subjects },
    { icon: "tasks", label: "Tarefas", value: s.tasks, detail: `${percent(s.tasks_completed, s.tasks)}% concluídas` },
    { icon: "calendar", label: "Eventos no Planner", value: s.events },
    { icon: "chart", label: "Avaliações", value: s.assessments, detail: `${number(s.grades)} com nota` },
    { icon: "sparkles", label: "Conversas com a AI", value: s.ai_conversations, detail: s.ai_conversations === null ? "Histórico por ativar" : undefined },
    { icon: "message", label: "Mensagens à AI", value: s.ai_messages, detail: s.ai_messages === null ? "Histórico por ativar" : undefined },
  ];

  const steps = funnel
    ? [
        { label: "Registados", value: funnel.registered },
        { label: "Email confirmado", value: funnel.confirmed },
        { label: "Criaram disciplinas", value: funnel.with_subject },
        { label: "Criaram tarefas", value: funnel.with_task },
        { label: "Usaram o Planner", value: funnel.with_event },
        ...(funnel.used_ai !== null ? [{ label: "Usaram a AULORA AI", value: funnel.used_ai }] : []),
      ]
    : [];
  const maxInst = Math.max(1, ...institutions.map((i) => i.users));

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Visão geral</h1>
        <p className="mt-1.5 text-sm text-slate-500">Como está a AULORA: utilizadores, atividade e uso das funcionalidades.</p>
      </div>

      <div className="stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard icon="user" label="Utilizadores" value={number(s.users_total)} detail={`+${number(s.users_new_7d)} nos últimos 7 dias`} />
        <KpiCard
          icon="trendingUp"
          label="Ativos (7 dias)"
          value={number(retention ? retention.wau : s.users_active_7d)}
          detail={retention ? `${percent(retention.wau, s.users_total)}% do total · ${number(retention.dau)} hoje` : `${percent(s.users_active_7d, s.users_total)}% do total (por último login)`}
        />
        <KpiCard icon="check" label="Email confirmado" value={`${percent(s.users_confirmed, s.users_total)}%`} detail={`${number(s.users_total - s.users_confirmed)} por confirmar`} />
        <KpiCard icon="shield" label="Suspensos" value={number(s.users_suspended)} detail={`${number(s.admins)} ${s.admins === 1 ? "admin" : "admins"}`} tone={s.users_suspended ? "alert" : "default"} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card
          title="Novos registos por dia"
          action={<span className="text-sm text-slate-500"><span className="font-semibold tabular-nums text-noite">{number(total30)}</span> em 30 dias</span>}
          className="lg:col-span-2"
        >
          <div className="px-5 pb-5 pt-6">
            <DailyBarChart data={signups} unit={["registo", "registos"]} caption="Novos registos por dia" />
          </div>
        </Card>

        <Card
          title="Registos recentes"
          action={
            <Link href="/admin/users" className="group inline-flex items-center gap-1 text-sm font-medium text-eletrico">
              Ver todos <Icon name="arrowRight" size={14} className="transition group-hover:translate-x-0.5" />
            </Link>
          }
        >
          {recent.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">Ainda não há utilizadores.</p>
          ) : (
            <ul className="px-2 pb-3">
              {recent.map((u) => (
                <li key={u.id}>
                  <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-nevoa">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-aurora-50 text-xs font-semibold text-eletrico">
                      {initials(u.full_name, u.email)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{u.full_name || u.email}</span>
                      <span className="block truncate text-xs text-slate-500">{relativeTime(u.created_at, now)}</span>
                    </span>
                    <UserBadges role={u.role} suspended={u.suspended} confirmed={Boolean(u.email_confirmed_at)} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Funil de ativação: barras horizontais (comparar etapas = magnitude) */}
        <Card title="Funil de ativação" className="lg:col-span-2">
          {steps.length === 0 ? (
            <p className="px-5 pb-6 pt-2 text-sm text-slate-500">Executa o SQL 05 para ver o funil.</p>
          ) : (
            <ol className="space-y-3 px-5 pb-5 pt-3">
              {steps.map((st, i) => {
                const pct = percent(st.value, steps[0].value);
                return (
                  <li key={st.label} className="grid grid-cols-[minmax(0,9.5rem)_1fr_4.5rem] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_5rem]">
                    <span className="truncate text-slate-600">{st.label}</span>
                    <span className="h-7 rounded-md bg-nevoa" aria-hidden>
                      <span className={`block h-7 rounded-md ${i === 0 ? "bg-noite" : "bg-eletrico"}`} style={{ width: `${Math.max(pct, st.value > 0 ? 2 : 0)}%` }} />
                    </span>
                    <span className="text-right tabular-nums">
                      <span className="font-semibold">{number(st.value)}</span>
                      <span className="ml-1 text-xs text-slate-400">{pct}%</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <Card title="Instituições">
          {institutions.length === 0 ? (
            <p className="px-5 pb-6 pt-2 text-sm text-slate-500">
              {funnel ? "Os estudantes ainda não indicaram a instituição." : "Executa o SQL 05 para ver as instituições."}
            </p>
          ) : (
            <ol className="space-y-3 px-5 pb-5 pt-3">
              {institutions.map((inst) => (
                <li key={inst.institution} className="text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate">{inst.institution}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{number(inst.users)}</span>
                  </div>
                  <span className="mt-1.5 block h-1.5 rounded-full bg-nevoa" aria-hidden>
                    <span className="block h-1.5 rounded-full bg-eletrico" style={{ width: `${(inst.users / maxInst) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      {ai && (
        <Card
          title="Perguntas à AULORA AI por dia"
          action={<span className="text-sm text-slate-500"><span className="font-semibold tabular-nums text-noite">{number(aiTotal)}</span> em 30 dias</span>}
        >
          <div className="px-5 pb-5 pt-6">
            {s.ai_messages === null ? (
              <p className="pb-2 text-sm text-slate-500">O histórico da AI ainda não está ativo (SQL 03), por isso não há contagens.</p>
            ) : (
              <DailyBarChart data={ai} unit={["pergunta", "perguntas"]} caption="Perguntas à AULORA AI por dia" />
            )}
          </div>
        </Card>
      )}

      <div>
        <h2 className="mb-4 text-lg font-semibold">Uso das funcionalidades</h2>
        <div className="stagger grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          {usage.map((u) => (
            <div key={u.label} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80">
              <Icon name={u.icon} size={18} className="text-eletrico" />
              <p className="mt-3 font-display text-2xl font-semibold tabular-nums">{number(u.value)}</p>
              <p className="text-xs font-medium text-slate-600">{u.label}</p>
              {u.detail && <p className="mt-0.5 text-[11px] text-slate-400">{u.detail}</p>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
