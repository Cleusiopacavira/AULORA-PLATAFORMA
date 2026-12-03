import Link from "next/link";
import { redirect } from "next/navigation";
import { can, requireAdmin } from "@/lib/admin/access";
import { getModuleOverview, getOverview, listUsers2, searchAudit, type ModuleRow, type Overview } from "@/lib/admin/control";
import { checkServices } from "@/lib/admin/health";
import { DEMO_MODULES, demoOverview, demoUsers } from "@/lib/admin/demo";
import { MODULES } from "@/lib/admin/modules-meta";
import { AUDIT_LABEL } from "@/lib/admin/types";
import { homeFor } from "@/components/admin/nav";
import { DailyBarChart } from "@/components/admin/DailyBarChart";
import { TrendChart } from "@/components/admin/TrendChart";
import { Card, Delta, EmptyState, ErrorState, HealthBadge, PageHeader, SegmentedLinks, StatCard, formatDate, number, percent, relativeTime, initials } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";
import { LegacyOverview } from "./LegacyOverview";
import { Suspense } from "react";
import { getAppSettings } from "@/lib/settings";
import { etaText } from "@/lib/downtime";

export const metadata = { title: "Visão geral" };

const PERIODS = [7, 30, 90] as const;
const fmtDay = (iso: string) => formatDate(`${iso}T12:00:00Z`);
/** Percentagem sem arredondar pequenas quantidades para "0%". */
const pctText = (part: number, total: number) => (part > 0 && percent(part, total) === 0 ? "<1%" : `${percent(part, total)}%`);

export default async function AdminOverviewPage({ searchParams }: PageProps<"/admin">) {
  const access = await requireAdmin();
  if (access.status !== "ok") return null;
  // Quem não tem acesso à visão geral (ex.: suporte) começa na sua primeira área.
  if (!can(access, "analytics")) redirect(homeFor(access.role, access.areas));
  if (!access.controlCenter) return <LegacyOverview />;

  const sp = await searchParams;
  const days = PERIODS.find((p) => String(p) === sp.p) ?? 30;
  const now = new Date();

  const [ovRes, modRes, recentRes, auditRes] = access.preview
    ? [
        { data: demoOverview(now, days), error: null },
        { data: { today: "", modules: DEMO_MODULES }, error: null },
        { data: demoUsers(now).slice(0, 5).map((u) => ({ ...u, last_active: null })), error: null },
        { data: [], error: null },
      ]
    : await Promise.all([
        getOverview(days),
        can(access, "modules") ? getModuleOverview() : Promise.resolve({ data: null, error: null }),
        can(access, "users") ? listUsers2({ limit: 5, offset: 0 }) : Promise.resolve({ data: null, error: null }),
        can(access, "audit") ? searchAudit({ limit: 6, offset: 0 }) : Promise.resolve({ data: null, error: null }),
      ]);

  if (!ovRes.data) return <ErrorState message="Não foi possível carregar a visão geral. Tenta recarregar a página." />;
  const o: Overview = ovRes.data;
  const modules: ModuleRow[] = modRes.data?.modules ?? [];
  const recent = recentRes.data ?? [];
  const audit = (auditRes.data ?? []).filter((a) => a.action !== "admin.login").slice(0, 5);
  const periodLabel = `últimos ${days} dias`;
  const settings = await getAppSettings();
  const paused = MODULES.filter((x) => x.toggle && !settings.modules[x.toggle]).map((x) => {
    const n = settings.moduleNotices[x.toggle!];
    return { key: x.key, label: x.label, kind: n?.kind ?? "maintenance", eta: etaText(n?.until ?? null, now) };
  });
  const trackedNote = o.tracked_since ? `atividade registada desde ${fmtDay(o.tracked_since)}` : "ainda sem registo de atividade";

  return (
    <>
      <PageHeader
        title="Visão geral"
        description="O estado da AULORA num relance. Todos os números vêm da base de dados; onde não há histórico suficiente, não se calcula comparação."
        actions={
          <>
            <SegmentedLinks
              label="Período"
              value={String(days)}
              options={PERIODS.map((p) => ({ value: String(p), label: `${p} dias`, href: `/admin?p=${p}` }))}
            />
            {/* <a> normal: é um ficheiro para descarregar */}
            <a href={`/admin/export/overview?p=${days}`} download className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-semibold ring-1 ring-inset ring-slate-200 hover:bg-nevoa">
              <Icon name="download" size={15} /> Relatório CSV
            </a>
          </>
        }
      />

      {paused.length > 0 && (
        <section aria-label="Módulos em pausa" className="flex flex-wrap items-start gap-3 rounded-2xl bg-amber-50 px-5 py-4 ring-1 ring-amber-200">
          <Icon name="settings" size={18} className="mt-0.5 shrink-0 text-amber-700" />
          <div className="min-w-0 flex-1 text-sm text-amber-900">
            <p className="font-semibold">{paused.length === 1 ? "1 módulo em pausa" : `${paused.length} módulos em pausa`} para os estudantes</p>
            <ul className="mt-1 space-y-0.5">
              {paused.map((x) => (
                <li key={x.key}>
                  {x.label} · {x.kind === "update" ? "atualização" : "manutenção"}
                  {x.eta ? ` · ${x.eta.replace(/^Previsão de regresso: /, "regressa ").replace(/\.$/, "")}` : " · sem previsão"}
                </li>
              ))}
            </ul>
          </div>
          <span className="flex gap-3 text-sm font-semibold">
            <a href="/estado" target="_blank" rel="noopener" className="text-amber-900 underline underline-offset-2">
              Página de estado
            </a>
            {access.role === "super_admin" && (
              <Link href="/admin/settings" className="text-amber-900 underline underline-offset-2">
                Gerir
              </Link>
            )}
          </span>
        </section>
      )}

      {/* Indicadores principais */}
      <section aria-label="Indicadores principais" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon="users" label="Utilizadores registados" value={number(o.users_total)} hint={`${percent(o.users_confirmed, o.users_total)}% com email confirmado · ${number(o.users_suspended)} suspensos`} />
        <StatCard icon="activity" label="Utilizadores ativos" value={number(o.active)} hint={`com atividade nos ${periodLabel}`}>
          <Delta value={o.active} prev={o.active_prev} />
        </StatCard>
        <StatCard icon="plus" label="Novos registos" value={number(o.signups)} hint={periodLabel}>
          <Delta value={o.signups} prev={o.signups_prev} />
        </StatCard>
        <StatCard
          icon="sparkles"
          label="Pedidos à AI com sucesso"
          value={number(o.ai_ok)}
          hint={`${periodLabel} · ${number(o.ai_failed)} falhado(s)${o.ai_ok + o.ai_failed ? ` (${pctText(o.ai_failed, o.ai_ok + o.ai_failed)})` : ""}`}
        >
          <Delta value={o.ai_ok} prev={o.ai_ok_prev} />
        </StatCard>
      </section>

      <section aria-label="Utilizadores ativos" className="grid grid-cols-3 gap-4">
        {[
          ["DAU", o.dau, "ativos hoje"],
          ["WAU", o.wau, "ativos nos últimos 7 dias"],
          ["MAU", o.mau, "ativos nos últimos 30 dias"],
        ].map(([k, v, t]) => (
          <div key={k as string} className="rounded-2xl bg-white px-5 py-4 ring-1 ring-slate-200/80">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{k}</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{number(v as number)}</p>
            <p className="text-xs text-slate-500">{t}</p>
          </div>
        ))}
        <p className="col-span-3 -mt-2 text-xs text-slate-400">
          Ativo = abriu o painel nesse dia (Africa/Luanda) · {trackedNote}. Registados não são o mesmo que ativos.
        </p>
      </section>

      {/* Gráficos */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Crescimento de utilizadores" action={<span className="text-xs text-slate-500">total acumulado</span>}>
          <div className="px-5 pb-5 pt-6">
            <TrendChart data={o.series.map((d) => ({ day: d.day, value: d.users }))} unit={["utilizador", "utilizadores"]} caption="Utilizadores registados (acumulado) por dia" />
          </div>
        </Card>
        <Card title="Registos por dia" action={<span className="text-sm text-slate-500"><span className="font-semibold tabular-nums text-noite">{number(o.signups)}</span> no período</span>}>
          <div className="px-5 pb-5 pt-6">
            <DailyBarChart data={o.series.map((d) => ({ day: d.day, value: d.signups }))} unit={["registo", "registos"]} caption="Novos registos por dia" />
          </div>
        </Card>
        <Card title="Atividade diária" action={<span className="text-xs text-slate-500">utilizadores ativos por dia</span>}>
          <div className="px-5 pb-5 pt-6">
            {o.tracked_since ? (
              <TrendChart data={o.series.map((d) => ({ day: d.day, value: d.active }))} unit={["utilizador ativo", "utilizadores ativos"]} caption="Utilizadores ativos por dia" />
            ) : (
              <EmptyState icon="activity" title="Ainda sem atividade registada" text="A atividade começa a ser contada quando os estudantes abrem o painel (SQL 15)." />
            )}
          </div>
        </Card>
        <Card title="Utilização da AI" action={<span className="text-xs text-slate-500">pedidos com sucesso por dia</span>}>
          <div className="px-5 pb-5 pt-6">
            {o.ai_since ? (
              <>
                <DailyBarChart data={o.series.map((d) => ({ day: d.day, value: d.ai_ok }))} unit={["pedido", "pedidos"]} caption="Pedidos à AI com sucesso por dia" />
                {o.ai_failed > 0 && (
                  <p className="mt-3 text-xs text-slate-500">
                    {number(o.ai_failed)} pedido(s) falhado(s) no período.{" "}
                    {can(access, "ai") && (
                      <Link href="/admin/ai" className="font-medium text-eletrico hover:underline">
                        Ver na Saúde da AI
                      </Link>
                    )}
                  </p>
                )}
              </>
            ) : (
              <EmptyState icon="sparkles" title="Sem registo de pedidos à AI" text="O registo técnico de pedidos começa com o SQL 15." />
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {can(access, "modules") && (
          <Card title="Utilização dos módulos" action={<Link href="/admin/modules" className="text-sm font-medium text-eletrico hover:underline">Detalhe</Link>}>
            <p className="px-5 text-xs text-slate-500">Utilizadores distintos com uso de cada módulo nos últimos 30 dias.</p>
            <HBars rows={modules.filter((m) => !["inicio", "profile", "notifications"].includes(m.key)).map((m) => ({ name: MODULES.find((x) => x.key === m.key)?.label ?? m.key, value: m.users_30d }))} unit="utilizadores" />
          </Card>
        )}
        <Card title="Utilizadores por instituição">
          <p className="px-5 text-xs text-slate-500">Todas as contas registadas, pela instituição indicada no perfil.</p>
          <HBars rows={o.institutions.map((i) => ({ name: i.name, value: i.value }))} unit="utilizadores" />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Suspense fallback={<ServicesSkeleton />}>
          <ServicesCard preview={access.preview} />
        </Suspense>

        {can(access, "users") && (
          <Card title="Registos recentes" action={<Link href="/admin/users" className="text-sm font-medium text-eletrico hover:underline">Ver todos</Link>}>
            {recent.length === 0 ? (
              <EmptyState icon="users" title="Ainda não há utilizadores" />
            ) : (
              <ul className="px-2 pb-3">
                {recent.map((u) => (
                  <li key={u.id}>
                    <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-nevoa">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-aurora-50 text-[11px] font-semibold text-eletrico">{initials(u.full_name, u.email)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{u.full_name || "Sem nome"}</span>
                        <span className="block truncate text-xs text-slate-500">{u.institution || "Sem instituição"}</span>
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{relativeTime(u.created_at, now)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {can(access, "audit") && (
          <Card title="Atividade administrativa" action={<Link href="/admin/audit" className="text-sm font-medium text-eletrico hover:underline">Auditoria</Link>}>
            {audit.length === 0 ? (
              <EmptyState icon="history" title="Sem ações recentes" />
            ) : (
              <ul className="px-5 pb-4">
                {audit.map((a) => (
                  <li key={a.id} className="flex gap-3 py-2">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.critical ? "bg-amber-400" : "bg-slate-300"}`} aria-hidden />
                    <span className="min-w-0 text-sm">
                      <span className="block">{AUDIT_LABEL[a.action] ?? a.action}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {a.actor_email ?? "Sistema"} · {relativeTime(a.created_at, now)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      <p className="flex items-center gap-1.5 text-xs text-slate-400">
        <Icon name="clock" size={12} /> Dados atualizados ao abrir a página · fuso Africa/Luanda.
      </p>
    </>
  );
}

/** Barras horizontais (comparar magnitudes): uma cor, valor ao lado, rótulo à esquerda. */
function HBars({ rows, unit }: { rows: { name: string; value: number }[]; unit: string }) {
  if (!rows.length || rows.every((r) => r.value === 0)) return <EmptyState icon="chart" title="Sem dados ainda" />;
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const max = Math.max(1, ...sorted.map((r) => r.value));
  return (
    <ol className="space-y-2.5 px-5 pb-5 pt-3" aria-label={`Em ${unit}`}>
      {sorted.map((r) => (
        <li key={r.name} className="grid grid-cols-[minmax(0,9rem)_1fr_3.5rem] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_4rem]">
          <span className="truncate text-slate-600" title={r.name}>
            {r.name}
          </span>
          <span className="h-2 rounded-full bg-nevoa" aria-hidden>
            <span className="block h-2 rounded-full bg-eletrico" style={{ width: `${Math.max((r.value / max) * 100, r.value > 0 ? 2 : 0)}%` }} />
          </span>
          <span className="text-right font-semibold tabular-nums">{number(r.value)}</span>
        </li>
      ))}
    </ol>
  );
}

/* Estado dos serviços: verificações de rede reais (podem demorar) — carregam à parte para não atrasar a página. */
async function ServicesCard({ preview }: { preview: boolean }) {
  const services = preview
    ? [
        { key: "db", name: "Base de dados", status: "ok" as const, detail: "Exemplo." },
        { key: "auth", name: "Autenticação", status: "ok" as const, detail: "Exemplo." },
        { key: "storage", name: "Armazenamento", status: "ok" as const, detail: "Exemplo." },
        { key: "ai", name: "Motor AULORA AI", status: "degraded" as const, detail: "Exemplo: 2 falhas em 20 pedidos." },
        { key: "push", name: "Notificações push (configuração)", status: "ok" as const, detail: "Exemplo." },
      ]
    : await checkServices();
  return (
    <Card title="Estado da plataforma" className="lg:col-span-1">
      <ul className="divide-y divide-slate-100 px-5 pb-3">
        {services.map((s) => (
          <li key={s.key} className="py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium">{s.name}</span>
              <HealthBadge status={s.status} />
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{s.detail}</p>
          </li>
        ))}
      </ul>
      <p className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">Verificado agora, a partir do servidor.</p>
    </Card>
  );
}

function ServicesSkeleton() {
  return (
    <Card title="Estado da plataforma" className="lg:col-span-1">
      <ul className="animate-pulse space-y-4 px-5 pb-5 pt-2" aria-label="A verificar os serviços">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="h-9 rounded-lg bg-slate-100" />
        ))}
      </ul>
    </Card>
  );
}
