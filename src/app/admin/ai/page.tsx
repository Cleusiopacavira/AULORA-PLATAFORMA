import Link from "next/link";
import { connection } from "next/server";
import { requireArea } from "@/lib/admin/access";
import { getAiByDay, getAiHealth, type AiDay, type AiHealthRow } from "@/lib/admin/modules";
import { getAiProviders, getVisionProviders } from "@/lib/ai/config";
import { getAppSettings } from "@/lib/settings";
import { DailyBarChart } from "@/components/admin/DailyBarChart";
import { Badge, Card, EmptyState, ErrorState, KpiCard, formatDateTime, number, percent, tableCell, tableHead } from "@/components/admin/ui";
import { getAiByRoute, getAiErrors, getAiOutcomes, type AiErrorRow, type AiOutcomes, type AiRouteRow } from "@/lib/admin/control";

const ROUTE_LABEL: Record<string, string> = {
  chat: "AULORA AI · conversa",
  plan: "AULORA AI · planos",
  flashcards: "Revisão · cartões",
  kamba: "Kamba · fotos",
  kamba_chat: "Kamba · conversa",
  lab: "AULORA Lab",
  research: "AULORA Research",
};

export const metadata = { title: "Saúde da AI" };

const LABEL: Record<string, string> = { groq: "Groq", gemini: "Google Gemini", openrouter: "OpenRouter", openai: "OpenAI", deploy: "Z.ai GLM" };
const ROUTE_HINT = "Conversa, planos, cartões e Kamba";

function status(r: AiHealthRow): { tone: "green" | "amber" | "red"; text: string } {
  if (r.failed === 0) return { tone: "green", text: "A funcionar" };
  const lastFailedAfterOk = r.last_error_at && (!r.last_ok_at || r.last_error_at > r.last_ok_at);
  if (lastFailedAfterOk && r.ok === 0) return { tone: "red", text: "Em baixo" };
  if (lastFailedAfterOk) return { tone: "amber", text: "Último pedido falhou" };
  return { tone: r.failed / r.total > 0.2 ? "amber" : "green", text: r.failed / r.total > 0.2 ? "Instável" : "A funcionar" };
}

const DEMO: AiHealthRow[] = [
  { provider: "groq", model: "openai/gpt-oss-120b", total: 412, ok: 398, failed: 14, avg_ms: 2300, p95_ms: 5100, last_ok_at: "2026-11-29T20:58:00Z", last_error_at: "2026-11-29T18:02:00Z", last_error: "429 Rate limit reached for model" },
  { provider: "gemini", model: "gemini-3.5-flash-lite", total: 133, ok: 133, failed: 0, avg_ms: 5600, p95_ms: 8900, last_ok_at: "2026-11-29T20:55:00Z", last_error_at: null, last_error: null },
  { provider: "openrouter", model: "nvidia/nemotron-3.5-super-vl:free", total: 6, ok: 2, failed: 4, avg_ms: 4100, p95_ms: 4400, last_ok_at: "2026-11-29T11:00:00Z", last_error_at: "2026-11-29T19:40:00Z", last_error: "503 Provider returned error" },
];

export default async function AdminAiPage({ searchParams }: PageProps<"/admin/ai">) {
  const access = await requireArea("ai");
  const sp = await searchParams;
  const hours = sp.periodo === "7d" ? 168 : 24;
  await connection();
  const now = new Date();
  const settings = await getAppSettings();

  const [healthRes, byDayRes] = access.preview
    ? [
        { data: DEMO, error: null },
        { data: Array.from({ length: 14 }, (_, i) => ({ day: new Date(now.getTime() - (13 - i) * 86_400_000).toISOString().slice(0, 10), ok: 30 + ((i * 7) % 20), failed: i % 5 === 0 ? 3 : 0 })) as AiDay[], error: null },
      ]
    : await Promise.all([getAiHealth(hours), getAiByDay(14)]);
  const outcomes: AiOutcomes | null = access.preview
    ? { requests: 500, answered: 496, recovered: 38, unanswered: 4, attempts: 545, failed_attempts: 49, avg_ms: 1900, p95_ms: 5200, tracked: true }
    : access.controlCenter
      ? (await getAiOutcomes(hours)).data
      : null;
  const [routesRes, errorsRes]: [{ data: AiRouteRow[] | null }, { data: AiErrorRow[] | null }] = access.preview
    ? [
        {
          data: [
            { route: "chat", total: 320, failed: 6, avg_ms: 2400, p95_ms: 5200, users: 61 },
            { route: "kamba", total: 96, failed: 3, avg_ms: 9800, p95_ms: 15200, users: 28 },
            { route: "research", total: 40, failed: 1, avg_ms: 6100, p95_ms: 11000, users: 7 },
          ],
        },
        { data: [{ created_at: now.toISOString(), route: "chat", provider: "groq", model: "openai/gpt-oss-120b", ms: 800, error: "429 Rate limit reached for model" }] },
      ]
    : access.controlCenter
      ? await Promise.all([getAiByRoute(hours), getAiErrors(hours === 24 ? 72 : 168)])
      : [{ data: null }, { data: null }];

  if (healthRes.error === "setup") return <ErrorState message="Falta correr o SQL 15 (supabase-config/sql/15_admin_plus.sql) no Supabase." />;
  if (!healthRes.data) return <ErrorState message="Não foi possível carregar a saúde da AI." />;

  const rows = healthRes.data;
  const total = rows.reduce((a, r) => a + r.total, 0);
  const failed = rows.reduce((a, r) => a + r.failed, 0);
  const okRows = rows.filter((r) => r.avg_ms);
  const avg = okRows.length ? Math.round(okRows.reduce((a, r) => a + (r.avg_ms ?? 0) * r.ok, 0) / Math.max(1, okRows.reduce((a, r) => a + r.ok, 0))) : null;
  const down = rows.filter((r) => status(r).tone === "red");

  // Cadeia em uso agora (só fornecedores com chave configurada no servidor).
  const textChain = getAiProviders(settings.aiChain.text).map((p) => `${LABEL[p.id]} · ${p.model}`);
  const visionChain = getVisionProviders(settings.aiChain.vision).map((p) => `${LABEL[p.id]} · ${p.model}`);

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Saúde da AI</h1>
          <p className="mt-1.5 text-sm text-slate-500">Pedidos a cada fornecedor ({ROUTE_HINT}). Sem o conteúdo das mensagens.</p>
        </div>
        <div className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200">
          {[
            ["24h", "Últimas 24 h"],
            ["7d", "7 dias"],
          ].map(([key, label]) => (
            <Link
              key={key}
              href={key === "24h" ? "/admin/ai" : "/admin/ai?periodo=7d"}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${(hours === 24) === (key === "24h") ? "bg-noite text-white" : "text-slate-600 hover:bg-nevoa"}`}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      {down.length > 0 && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          <b>Atenção:</b> {down.map((r) => `${LABEL[r.provider] ?? r.provider} (${r.model})`).join(", ")} não {down.length > 1 ? "estão" : "está"} a responder. Os pedidos passam para o fornecedor seguinte; se for permanente, troca o modelo em{" "}
          <Link href="/admin/config" className="font-semibold underline">
            Configuração
          </Link>
          .
        </p>
      )}

      {outcomes?.tracked ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard
              icon="check"
              label="Pedidos respondidos"
              value={outcomes.requests ? `${percent(outcomes.answered, outcomes.requests)}%` : "—"}
              detail={`${number(outcomes.answered)} de ${number(outcomes.requests)} pedidos dos estudantes`}
              tone={outcomes.requests && outcomes.unanswered / outcomes.requests > 0.05 ? "alert" : "default"}
            />
            <KpiCard icon="refresh" label="Recuperados pelo fallback" value={number(outcomes.recovered)} detail="um fornecedor falhou e o seguinte respondeu" />
            <KpiCard icon="alert" label="Sem resposta" value={number(outcomes.unanswered)} detail="todos os fornecedores falharam" tone={outcomes.unanswered ? "alert" : "default"} />
            <KpiCard
              icon="clock"
              label="Tempo de resposta"
              value={outcomes.avg_ms ? `${(outcomes.avg_ms / 1000).toFixed(1).replace(".", ",")} s` : "—"}
              detail={outcomes.p95_ms ? `p95 ${(outcomes.p95_ms / 1000).toFixed(1).replace(".", ",")} s · até à resposta completa` : "até à resposta completa"}
            />
          </div>
          <p className="-mt-3 text-xs text-slate-500">
            Tentativas a fornecedores: {number(outcomes.attempts)}, das quais {number(outcomes.failed_attempts)} falharam ({percent(outcomes.failed_attempts, outcomes.attempts)}%). Uma tentativa falhada não
            significa um estudante sem resposta: o motor passa ao fornecedor seguinte e põe em pausa, durante algum tempo, quem atingiu o limite.
          </p>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard icon="sparkles" label="Tentativas" value={number(total)} detail={hours === 24 ? "nas últimas 24 h" : "nos últimos 7 dias"} />
          <KpiCard
            icon="check"
            label="Tentativas com sucesso"
            value={total ? `${percent(total - failed, total)}%` : "—"}
            detail={`${number(failed)} falharam (inclui as recuperadas pelo fornecedor seguinte)`}
            tone={total && failed / total > 0.15 ? "alert" : "default"}
          />
          <KpiCard icon="clock" label="Tempo médio" value={avg ? `${(avg / 1000).toFixed(1).replace(".", ",")} s` : "—"} detail="até à resposta completa" />
          <KpiCard icon="alert" label="Fornecedores em baixo" value={String(down.length)} detail={down.length ? "ver tabela" : "todos a responder"} tone={down.length ? "alert" : "default"} />
        </div>
      )}

      <Card title="Por fornecedor e modelo">
        {rows.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-slate-400">Ainda sem pedidos neste período.</p>
        ) : (
          <div className="relative overflow-x-auto px-5 pb-5">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Fornecedor</th>
                  <th className="py-2 pr-4 font-semibold">Estado</th>
                  <th className="py-2 pr-4 text-right font-semibold">Pedidos</th>
                  <th className="py-2 pr-4 text-right font-semibold">Falhas</th>
                  <th className="py-2 pr-4 text-right font-semibold">Médio / p95</th>
                  <th className="py-2 font-semibold">Último erro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const st = status(r);
                  return (
                    <tr key={`${r.provider}-${r.model}`} className="align-top">
                      <td className="py-3 pr-4">
                        <p className="font-medium">{LABEL[r.provider] ?? r.provider}</p>
                        <p className="text-xs text-slate-400">{r.model}</p>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone={st.tone}>{st.text}</Badge>
                      </td>
                      <td className="py-3 pr-4 text-right tabular-nums">{number(r.total)}</td>
                      <td className="py-3 pr-4 text-right tabular-nums">{r.failed ? `${number(r.failed)} (${percent(r.failed, r.total)}%)` : "0"}</td>
                      <td className="py-3 pr-4 text-right tabular-nums">
                        {r.avg_ms ? `${(r.avg_ms / 1000).toFixed(1)} / ${((r.p95_ms ?? 0) / 1000).toFixed(1)} s` : "—"}
                      </td>
                      <td className="max-w-xs py-3">
                        {r.last_error ? (
                          <>
                            <p className="line-clamp-2 text-xs text-red-700">{r.last_error}</p>
                            <p className="text-[11px] text-slate-400">{formatDateTime(r.last_error_at)}</p>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {routesRes.data && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Utilização por funcionalidade">
            {routesRes.data.length === 0 ? (
              <EmptyState icon="activity" title="Sem pedidos neste período" />
            ) : (
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="border-y border-slate-100 bg-slate-50/70">
                    <tr>
                      <th scope="col" className={tableHead}>Funcionalidade</th>
                      <th scope="col" className={`${tableHead} text-right`}>Pedidos</th>
                      <th scope="col" className={`${tableHead} text-right`}>Falhas</th>
                      <th scope="col" className={`${tableHead} text-right`}>Médio / p95</th>
                      <th scope="col" className={`${tableHead} text-right`}>Estudantes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {routesRes.data.map((r) => (
                      <tr key={r.route}>
                        <td className={`${tableCell} font-medium`}>{ROUTE_LABEL[r.route] ?? r.route}</td>
                        <td className={`${tableCell} text-right tabular-nums`}>{number(r.total)}</td>
                        <td className={`${tableCell} text-right tabular-nums ${r.total && r.failed / r.total >= 0.2 ? "font-semibold text-red-600" : ""}`}>
                          {number(r.failed)} <span className="text-xs text-slate-400">({percent(r.failed, r.total)}%)</span>
                        </td>
                        <td className={`${tableCell} text-right tabular-nums`}>{r.avg_ms ? `${(r.avg_ms / 1000).toFixed(1)} / ${((r.p95_ms ?? 0) / 1000).toFixed(1)} s` : "—"}</td>
                        <td className={`${tableCell} text-right tabular-nums`}>{number(r.users)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title="Histórico de erros">
            {!errorsRes.data || errorsRes.data.length === 0 ? (
              <EmptyState icon="check" title="Sem erros registados" text={hours === 24 ? "Nas últimas 72 horas." : "Nos últimos 7 dias."} />
            ) : (
              <ol className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto px-5 pb-3">
                {errorsRes.data.map((e, i) => (
                  <li key={i} className="py-2.5 text-sm">
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                      <span className="font-medium text-noite">{LABEL[e.provider] ?? e.provider}</span>
                      <span>{e.model}</span>
                      <span>· {ROUTE_LABEL[e.route] ?? e.route}</span>
                      <span>· {formatDateTime(e.created_at)}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-red-700">{e.error ?? "Erro sem mensagem"}</p>
                  </li>
                ))}
              </ol>
            )}
            <p className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">Quando um fornecedor falha, o pedido passa automaticamente ao seguinte da cadeia (fallback). Sem conteúdo das mensagens e sem chaves.</p>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        {byDayRes.data && (
          <Card title="Pedidos com sucesso por dia (14 dias)" className="lg:col-span-3">
            <div className="px-5 pb-5">
              <DailyBarChart data={byDayRes.data.map((d) => ({ day: d.day, value: d.ok }))} unit={["pedido", "pedidos"]} caption="Pedidos à AI com sucesso por dia" />
              <p className="mt-2 text-xs text-slate-500">
                Falhas no período: {number(byDayRes.data.reduce((a, d) => a + d.failed, 0))}.
              </p>
            </div>
          </Card>
        )}
        <Card title="Ordem em uso agora" className="lg:col-span-2">
          <div className="space-y-4 px-5 pb-5 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Texto (conversa, planos, cartões)</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5">{textChain.length ? textChain.map((t) => <li key={t}>{t}</li>) : <li>Nenhum fornecedor com chave</li>}</ol>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Fotos (Kamba)</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5">{visionChain.length ? visionChain.map((t) => <li key={t}>{t}</li>) : <li>Nenhum fornecedor com chave</li>}</ol>
            </div>
            {access.role === "super_admin" && (
              <Link href="/admin/config" className="inline-block font-medium text-eletrico hover:underline">
                Mudar modelos e ordem →
              </Link>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
