import Link from "next/link";
import { connection } from "next/server";
import { requireArea } from "@/lib/admin/access";
import { getTicketCounts, listTickets } from "@/lib/admin/queries";
import { DEMO_TICKET_COUNTS, demoTickets } from "@/lib/admin/demo";
import { TICKET_PRIORITY, TICKET_STATUS, type AdminTicket2, type TicketStatus } from "@/lib/admin/types";
import { ErrorState, PageHeader, Pagination } from "@/components/admin/ui";
import { listSupportAgents, listTickets2 } from "@/lib/admin/control";
import { getCurrentUser } from "@/lib/supabase/user";
import { TicketList } from "./TicketList";
import { SupportDesk } from "./SupportDesk";

export const metadata = { title: "Suporte" };

const PAGE_SIZE = 30;

export default async function AdminSupportPage({ searchParams }: PageProps<"/admin/support">) {
  const access = await requireArea("support");
  const sp = await searchParams;
  await connection();
  const now = new Date();

  const status: TicketStatus | "all" =
    typeof sp.estado === "string" && (sp.estado === "all" || sp.estado in TICKET_STATUS) ? (sp.estado as TicketStatus | "all") : "open";
  const page = Math.max(1, Number(typeof sp.pagina === "string" ? sp.pagina : 1) || 1);
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const priority = typeof sp.prioridade === "string" && sp.prioridade in TICKET_PRIORITY ? sp.prioridade : "";
  const assigned = sp.atribuido === "me" || sp.atribuido === "none" ? sp.atribuido : "";
  const desk = access.controlCenter;

  const [listRes, countsRes] = access.preview
    ? [
        { data: demoTickets(now).filter((t) => status === "all" || t.status === status), error: null },
        { data: DEMO_TICKET_COUNTS, error: null },
      ]
    : await Promise.all([
        desk ? listTickets2({ status, search: q, priority, assigned, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }) : listTickets(status, PAGE_SIZE, (page - 1) * PAGE_SIZE),
        getTicketCounts(),
      ]);
  const agents = desk && !access.preview ? ((await listSupportAgents()).data ?? []) : [];
  const me = access.preview ? "" : (await getCurrentUser()).id;
  const qs = (extra: Record<string, string>) => {
    const u = new URLSearchParams({ estado: status, ...(q ? { q } : {}), ...(priority ? { prioridade: priority } : {}), ...(assigned ? { atribuido: assigned } : {}), ...extra });
    return `/admin/support?${u.toString()}`;
  };

  const tickets = listRes.data ?? [];
  const counts = countsRes.data;
  const pages = Math.max(1, Math.ceil((tickets[0]?.total_count ?? 0) / PAGE_SIZE));
  const tabs: [TicketStatus | "all", string, number | null][] = [
    ["open", "Novos", counts?.open ?? null],
    ["in_progress", "Em análise", counts?.in_progress ?? null],
    ["resolved", "Resolvidos", counts?.resolved ?? null],
    ["all", "Todos", counts ? counts.open + counts.in_progress + counts.resolved : null],
  ];

  return (
    <>
      <PageHeader
        title="Suporte"
        description="Pedidos de ajuda, erros e sugestões dos estudantes. A resposta aparece na página «Ajuda» de cada um; mudanças e respostas ficam no histórico do pedido."
      />

      <nav aria-label="Estado" className="flex flex-wrap gap-1.5">
        {tabs.map(([key, label, n]) => (
          <Link
            key={key}
            href={qs({ estado: key })}
            aria-current={status === key ? "true" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              status === key ? "bg-noite text-white" : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-nevoa"
            }`}
          >
            {label}
            {n !== null && <span className={`rounded-full px-1.5 tabular-nums ${status === key ? "bg-white/20" : "bg-slate-100"}`}>{n}</span>}
          </Link>
        ))}
      </nav>

      {desk && (
        <form action="/admin/support" role="search" className="flex flex-wrap gap-2">
          <input type="hidden" name="estado" value={status} />
          <input name="q" defaultValue={q} placeholder="Procurar no assunto, mensagem ou email…" aria-label="Procurar pedidos" className="h-10 min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
          <select name="prioridade" defaultValue={priority} aria-label="Prioridade" className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="">Todas as prioridades</option>
            {Object.entries(TICKET_PRIORITY).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select name="atribuido" defaultValue={assigned} aria-label="Responsável" className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="">Qualquer responsável</option>
            <option value="me">Atribuídos a mim</option>
            <option value="none">Sem responsável</option>
          </select>
          <button className="h-10 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800">Filtrar</button>
        </form>
      )}

      {listRes.error === "setup" ? (
        <ErrorState message="Executa o SQL 05 (supabase-config/sql/05_admin_extra.sql) para ativar o suporte." />
      ) : listRes.error ? (
        <ErrorState message="Não foi possível carregar os pedidos." />
      ) : (
        <>
          {desk && !access.preview ? (
            <SupportDesk tickets={tickets as AdminTicket2[]} agents={agents} me={me} nowIso={now.toISOString()} preview={false} />
          ) : access.preview ? (
            <SupportDesk
              tickets={tickets.map((t, i) => ({ ...t, priority: i === 0 ? "high" : "normal", assigned_to: null, assignee_email: null, updated_at: t.created_at, events: 0 }) as AdminTicket2)}
              agents={[]}
              me=""
              nowIso={now.toISOString()}
              preview
            />
          ) : (
            <TicketList tickets={tickets} nowIso={now.toISOString()} />
          )}
          {pages > 1 && (
            <div className="rounded-2xl bg-white ring-1 ring-slate-200/80">
              <Pagination page={page} pages={pages} href={(p) => qs({ pagina: String(p) })} />
            </div>
          )}
        </>
      )}
    </>
  );
}
