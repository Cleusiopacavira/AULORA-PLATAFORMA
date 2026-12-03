import { connection } from "next/server";
import { requireArea } from "@/lib/admin/access";
import { getRetention, type Retention } from "@/lib/admin/modules";
import { DailyBarChart } from "@/components/admin/DailyBarChart";
import { Card, ErrorState, KpiCard, formatDate, number, percent } from "@/components/admin/ui";

export const metadata = { title: "Retenção" };

function demo(now: Date): Retention {
  const day = (i: number) => new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
  return {
    dau: 46, wau: 182, mau: 410, tracked_since: day(60),
    daily: Array.from({ length: 30 }, (_, i) => ({ day: day(29 - i), value: 30 + Math.round(18 * Math.abs(Math.sin(i / 2))) })),
    cohorts: Array.from({ length: 8 }, (_, i) => {
      const users = 40 + i * 6;
      return { week: day(7 * i + 3), users, w1: i >= 1 ? Math.round(users * 0.55) : 0, w2: i >= 2 ? Math.round(users * 0.42) : 0, w3: i >= 3 ? Math.round(users * 0.36) : 0, w4: i >= 4 ? Math.round(users * 0.31) : 0 };
    }),
    institutions: [
      { name: "Universidade Agostinho Neto", value: 140 },
      { name: "ISPTEC", value: 88 },
      { name: "Universidade Católica de Angola", value: 61 },
      { name: "Sem instituição", value: 25 },
    ],
    modules_30d: { kamba: 210, review: 160, ai: 305, mochila: 70, tasks: 250 },
  };
}

const MODULES: [keyof Retention["modules_30d"], string][] = [
  ["ai", "AULORA AI"],
  ["tasks", "Tarefas"],
  ["kamba", "Kamba"],
  ["review", "Revisão"],
  ["mochila", "Mochila"],
];

import { getActivityFrequency, type Frequency } from "@/lib/admin/control";

export default async function AdminRetentionPage() {
  const access = await requireArea("analytics");
  await connection();
  const now = new Date();
  const res = access.preview ? { data: demo(now), error: null } : await getRetention();
  if (res.error === "setup") return <ErrorState message="Falta correr o SQL 15 (supabase-config/sql/15_admin_plus.sql) no Supabase." />;
  if (!res.data) return <ErrorState message="Não foi possível carregar a retenção." />;
  const r = res.data;
  const freq: Frequency | null = access.preview
    ? { registered: 520, active_30d: r.mau, buckets: [{ label: "1 dia", value: 140 }, { label: "2–3 dias", value: 110 }, { label: "4–7 dias", value: 80 }, { label: "8–14 dias", value: 50 }, { label: "15+ dias", value: 30 }] }
    : access.controlCenter
      ? (await getActivityFrequency()).data
      : null;
  const maxFreq = Math.max(1, ...(freq?.buckets.map((b) => b.value) ?? [1]));
  const stickiness = r.mau ? Math.round((r.dau / r.mau) * 100) : 0;
  const maxInst = Math.max(1, ...r.institutions.map((i) => i.value));
  const maxMod = Math.max(1, ...Object.values(r.modules_30d));
  const cell = (n: number, of: number, show: boolean) => {
    if (!show) return <td className="px-2 py-2 text-center text-slate-300">·</td>;
    const p = percent(n, of);
    return (
      <td className="px-2 py-2 text-center tabular-nums">
        <span className="inline-block min-w-12 rounded-md px-1.5 py-1 text-xs font-semibold" style={{ backgroundColor: `rgba(47,107,255,${0.08 + (p / 100) * 0.6})`, color: p > 45 ? "#fff" : "#0B1B3F" }}>
          {of ? `${p}%` : "—"}
        </span>
      </td>
    );
  };
  // Uma semana "já aconteceu" se o seu fim (início + 7·k + 6) já passou.
  const passed = (week: string, k: number) => new Date(`${week}T00:00:00Z`).getTime() + (7 * k + 6) * 86_400_000 < now.getTime();

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Retenção e uso</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Um estudante conta como ativo no dia em que abre o painel.
          {r.tracked_since ? ` Dados desde ${formatDate(r.tracked_since)}.` : " A contagem começa a partir de agora."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard icon="user" label="Ativos hoje" value={number(r.dau)} detail="DAU" />
        <KpiCard icon="calendar" label="Ativos (7 dias)" value={number(r.wau)} detail="WAU" />
        <KpiCard icon="trendingUp" label="Ativos (30 dias)" value={number(r.mau)} detail="MAU" />
        <KpiCard icon="flame" label="Hábito" value={`${stickiness}%`} detail="DAU ÷ MAU: quantos voltam todos os dias" />
      </div>

      {freq && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card title="Registados vs. ativos">
            <div className="space-y-3 px-5 pb-5 text-sm">
              <p className="flex items-baseline justify-between">
                <span className="text-slate-600">Contas registadas</span>
                <span className="font-display text-2xl font-semibold tabular-nums">{number(freq.registered)}</span>
              </p>
              <p className="flex items-baseline justify-between">
                <span className="text-slate-600">Ativas nos últimos 30 dias</span>
                <span className="font-display text-2xl font-semibold tabular-nums">{number(freq.active_30d)}</span>
              </p>
              <div className="h-2 rounded-full bg-nevoa" aria-hidden>
                <div className="h-2 rounded-full bg-eletrico" style={{ width: `${percent(freq.active_30d, freq.registered)}%` }} />
              </div>
              <p className="text-xs text-slate-500">{percent(freq.active_30d, freq.registered)}% das contas registadas usaram a AULORA nos últimos 30 dias.</p>
            </div>
          </Card>
          <Card title="Frequência de utilização (30 dias)" className="lg:col-span-2">
            <p className="px-5 text-xs text-slate-500">Dos estudantes ativos, em quantos dos últimos 30 dias abriram a AULORA.</p>
            <ol className="space-y-2.5 px-5 pb-5 pt-3">
              {freq.buckets.map((b) => (
                <li key={b.label} className="grid grid-cols-[5.5rem_1fr_4rem] items-center gap-3 text-sm">
                  <span className="text-slate-600">{b.label}</span>
                  <span className="h-2 rounded-full bg-nevoa" aria-hidden>
                    <span className="block h-2 rounded-full bg-eletrico" style={{ width: `${(b.value / maxFreq) * 100}%` }} />
                  </span>
                  <span className="text-right font-semibold tabular-nums">{number(b.value)}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}

      <Card title="Estudantes ativos por dia (30 dias)">
        <div className="px-5 pb-5">
          <DailyBarChart data={r.daily} unit={["estudante", "estudantes"]} caption="Estudantes ativos por dia" />
        </div>
      </Card>

      <Card title="Voltam depois de se registarem?">
        <p className="px-5 text-sm text-slate-500">De quem se registou em cada semana, quantos voltaram a usar a AULORA 1, 2, 3 e 4 semanas depois.</p>
        <div className="relative overflow-x-auto px-5 pb-5 pt-3">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="py-2 pr-4 text-left font-semibold">Semana do registo</th>
                <th className="px-2 py-2 text-right font-semibold">Registos</th>
                {["+1 sem.", "+2 sem.", "+3 sem.", "+4 sem."].map((h) => (
                  <th key={h} className="px-2 py-2 text-center font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {r.cohorts.map((c) => (
                <tr key={c.week}>
                  <td className="py-2 pr-4">{formatDate(c.week)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{number(c.users)}</td>
                  {cell(c.w1, c.users, passed(c.week, 1))}
                  {cell(c.w2, c.users, passed(c.week, 2))}
                  {cell(c.w3, c.users, passed(c.week, 3))}
                  {cell(c.w4, c.users, passed(c.week, 4))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Módulos mais usados (30 dias)">
          <ul className="space-y-3 px-5 pb-5">
            {MODULES.sort((a, b) => r.modules_30d[b[0]] - r.modules_30d[a[0]]).map(([key, label]) => (
              <li key={key}>
                <div className="flex justify-between text-sm">
                  <span>{label}</span>
                  <span className="tabular-nums text-slate-500">{number(r.modules_30d[key])} estudantes</span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-nevoa" aria-hidden>
                  <div className="h-2 rounded-full bg-eletrico" style={{ width: `${(r.modules_30d[key] / maxMod) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Ativos por instituição (30 dias)">
          {r.institutions.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-slate-400">Ainda sem dados.</p>
          ) : (
            <ul className="space-y-3 px-5 pb-5">
              {r.institutions.map((i) => (
                <li key={i.name}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="truncate">{i.name}</span>
                    <span className="shrink-0 tabular-nums text-slate-500">{number(i.value)}</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-nevoa" aria-hidden>
                    <div className="h-2 rounded-full bg-noite" style={{ width: `${(i.value / maxInst) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
