import Link from "next/link";
import { connection } from "next/server";
import { requireArea } from "@/lib/admin/access";
import { getKambaByDay, getModuleStats, listSharedNotes, type ModuleStats, type SharedNote } from "@/lib/admin/modules";
import { getAppSettings } from "@/lib/settings";
import { DailyBarChart } from "@/components/admin/DailyBarChart";
import { Card, ErrorState, KpiCard, PageHeader, number, percent, tableCell, tableHead } from "@/components/admin/ui";
import { getModuleOverview, type ModuleRow } from "@/lib/admin/control";
import { DEMO_MODULES } from "@/lib/admin/demo";
import { MODULES } from "@/lib/admin/modules-meta";
import { Icon } from "@/components/ui/Icon";
import { formatBytes } from "@/lib/mochila/files";
import { SharedList } from "./SharedList";

export const metadata = { title: "Módulos" };

const DEMO_STATS: ModuleStats = {
  kamba_total: 184, kamba_7d: 52, kamba_today: 9, kamba_users_7d: 31, kamba_shared: 23, kamba_views: 412, kamba_messages: 260,
  review_decks: 47, review_cards: 1290, review_7d: 2210, review_users_7d: 38,
  mochila_files: 96, mochila_bytes: 312_000_000, mochila_users: 22,
  push_devices: 64, push_users: 51, notif_sent_7d: 380, notif_7d: 520, notif_failed_7d: 6,
};
const DEMO_SHARED: SharedNote[] = [
  { id: "00000000-0000-4000-8000-0000000a0001", title: "Regra da cadeia (derivadas)", subject: "Cálculo II", views: 87, shared_at: "2026-11-27T10:00:00Z", share_code: "Abcdefghij12", user_id: "00000000-0000-4000-8000-000000000007", user_email: "joao@exemplo.ao" },
  { id: "00000000-0000-4000-8000-0000000a0002", title: "Leis de Newton", subject: "Física I", views: 41, shared_at: "2026-11-25T15:00:00Z", share_code: "Zyxwvutsrq98", user_id: "00000000-0000-4000-8000-000000000008", user_email: "maria@exemplo.ao" },
];

export default async function AdminModulesPage({ searchParams }: PageProps<"/admin/modules">) {
  const access = await requireArea("modules");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  await connection();
  const now = new Date();

  const [statsRes, byDayRes, sharedRes, settings] = access.preview
    ? [
        { data: DEMO_STATS, error: null },
        { data: Array.from({ length: 30 }, (_, i) => ({ day: new Date(now.getTime() - (29 - i) * 86_400_000).toISOString().slice(0, 10), value: Math.round(3 + 6 * Math.abs(Math.sin(i / 3))) })), error: null },
        { data: DEMO_SHARED, error: null },
        await getAppSettings(),
      ]
    : await Promise.all([getModuleStats(), getKambaByDay(30), listSharedNotes(q, 50, 0), getAppSettings()]);
  const overview: ModuleRow[] | null = access.preview ? DEMO_MODULES : access.controlCenter ? ((await getModuleOverview()).data?.modules ?? null) : null;

  if (statsRes.error === "setup") {
    return <ErrorState message="Falta correr o SQL 14 (supabase-config/sql/14_admin_modulos.sql) no Supabase." />;
  }
  if (!statsRes.data) return <ErrorState message="Não foi possível carregar as estatísticas dos módulos." />;
  const s = statsRes.data;
  const off = (Object.entries(settings.modules) as [string, boolean][]).filter(([, on]) => !on).map(([k]) => MODULES.find((m) => m.toggle === k)?.label ?? k);

  return (
    <>
      <PageHeader
        title="Módulos"
        description="Os 13 módulos dos estudantes: estado, utilização e erros. Ligar e desligar faz-se nas Definições (mecanismo real, verificado no servidor)."
        actions={
          access.role === "super_admin" ? (
            <Link href="/admin/settings" className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold ring-1 ring-inset ring-slate-200 hover:bg-nevoa">
              <Icon name="settings" size={15} /> Ligar/desligar
            </Link>
          ) : undefined
        }
      />

      {off.length > 0 && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Desligado{off.length > 1 ? "s" : ""} neste momento: <b>{off.join(", ")}</b>.
        </p>
      )}

      {overview && (
        <Card title="Todos os módulos">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-y border-slate-100 bg-slate-50/70">
                <tr>
                  <th scope="col" className={tableHead}>Módulo</th>
                  <th scope="col" className={tableHead}>Estado</th>
                  <th scope="col" className={`${tableHead} text-right`}>Utilizadores (30 dias)</th>
                  <th scope="col" className={`${tableHead} text-right`}>Itens</th>
                  <th scope="col" className={`${tableHead} text-right`}>Pedidos AI (7 dias)</th>
                  <th scope="col" className={`${tableHead} text-right`}>Falhas AI</th>
                  <th scope="col" className={tableHead}>Depende de</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MODULES.map((m) => {
                  const r = overview.find((x) => x.key === m.key);
                  const on = m.toggle ? settings.modules[m.toggle] : true;
                  const rate = r?.ai_requests_7d ? percent(r.ai_failed_7d ?? 0, r.ai_requests_7d) : 0;
                  return (
                    <tr key={m.key}>
                      <td className={tableCell}>
                        <span className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-nevoa text-noite">
                            <Icon name={m.icon} size={15} />
                          </span>
                          <span className="font-medium">{m.label}</span>
                        </span>
                      </td>
                      <td className={tableCell}>
                        {!m.toggle ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">Essencial</span>
                        ) : on ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Ligado</span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Desligado</span>
                        )}
                      </td>
                      <td className={`${tableCell} text-right tabular-nums`} title={`Utilizadores que ${m.activity}`}>
                        <span className="font-semibold">{number(r?.users_30d ?? null)}</span>
                        <span className="block text-[11px] text-slate-400">{m.activity}</span>
                      </td>
                      <td className={`${tableCell} text-right tabular-nums`}>
                        {number(r?.items ?? null)} <span className="block text-[11px] text-slate-400">{m.items}</span>
                      </td>
                      <td className={`${tableCell} text-right tabular-nums`}>{r?.ai_requests_7d === null || r?.ai_requests_7d === undefined ? <span className="text-slate-300">—</span> : number(r.ai_requests_7d)}</td>
                      <td className={`${tableCell} text-right tabular-nums`}>
                        {r?.ai_failed_7d === null || r?.ai_failed_7d === undefined ? (
                          <span className="text-slate-300">—</span>
                        ) : (
                          <span className={rate >= 20 ? "font-semibold text-red-600" : rate >= 5 ? "text-amber-700" : ""}>
                            {number(r.ai_failed_7d)}
                            {r.ai_requests_7d ? <span className="block text-[11px] text-slate-400">{rate}%</span> : null}
                          </span>
                        )}
                      </td>
                      <td className={`${tableCell} text-xs text-slate-500`}>{m.deps.join(" · ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
            Essenciais não se desligam (partiriam a plataforma). Os números vêm das tabelas de cada módulo; um módulo cujo SQL ainda não foi executado mostra 0.
          </p>
        </Card>
      )}

      {/* Kamba */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Kamba</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard icon="camera" label="Fotos explicadas" value={number(s.kamba_total)} detail={`${number(s.kamba_today)} hoje · ${number(s.kamba_7d)} em 7 dias`} />
          <KpiCard icon="user" label="Estudantes (7 dias)" value={number(s.kamba_users_7d)} detail="usaram o Kamba" />
          <KpiCard icon="share" label="Links partilhados" value={number(s.kamba_shared)} detail={`${number(s.kamba_views)} visitas no total`} />
          <KpiCard icon="message" label="Perguntas ao Kamba" value={number(s.kamba_messages)} detail="mensagens na conversa" />
        </div>
        {byDayRes.data && (
          <Card title="Fotos explicadas por dia (30 dias)">
            <div className="px-5 pb-5">
              <DailyBarChart data={byDayRes.data} unit={["foto", "fotos"]} caption="Fotos explicadas pelo Kamba por dia" />
            </div>
          </Card>
        )}
      </section>

      {/* Outros módulos */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Revisão, Mochila e notificações</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard icon="cards" label="Cartões de revisão" value={number(s.review_cards)} detail={`${number(s.review_decks)} baralhos`} />
          <KpiCard icon="check" label="Revisões (7 dias)" value={number(s.review_7d)} detail={`${number(s.review_users_7d)} estudantes`} />
          <KpiCard icon="folder" label="Mochila" value={formatBytes(s.mochila_bytes)} detail={`${number(s.mochila_files)} ficheiros · ${number(s.mochila_users)} estudantes`} />
          <KpiCard
            icon="bell"
            label="Notificações push"
            value={number(s.push_devices)}
            detail={`${number(s.push_users)} estudantes · ${number(s.notif_sent_7d)} enviadas em 7 dias${s.notif_failed_7d ? ` · ${number(s.notif_failed_7d)} falharam` : ""}`}
            tone={s.notif_failed_7d > s.notif_sent_7d / 4 && s.notif_failed_7d > 5 ? "alert" : "default"}
          />
        </div>
      </section>

      {/* Moderação */}
      <Card title="Links públicos do Kamba">
        <p className="px-5 text-sm text-slate-500">
          Explicações que os estudantes partilharam com a turma. Se alguma tiver conteúdo impróprio, desliga o link — o estudante mantém a explicação, mas o link deixa de abrir. Fica na auditoria.
        </p>
        <SharedList items={sharedRes.data ?? []} query={q} error={sharedRes.error ? "Não foi possível carregar a lista." : ""} preview={access.preview} />
      </Card>
    </>
  );
}
