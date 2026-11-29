import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin/access";
import { getTicketCounts, listTickets } from "@/lib/admin/queries";
import { DEMO_TICKET_COUNTS, demoTickets } from "@/lib/admin/demo";
import { TICKET_STATUS, type TicketStatus } from "@/lib/admin/types";
import { ErrorState, Pagination } from "@/components/admin/ui";
import { TicketList } from "./TicketList";

export const metadata = { title: "Suporte" };

const PAGE_SIZE = 30;

export default async function AdminSupportPage({ searchParams }: PageProps<"/admin/support">) {
  const access = await requireAdmin();
  if (access.status !== "ok") return null;
  const sp = await searchParams;
  await connection();
  const now = new Date();

  const status: TicketStatus | "all" =
    typeof sp.estado === "string" && (sp.estado === "all" || sp.estado in TICKET_STATUS) ? (sp.estado as TicketStatus | "all") : "open";
  const page = Math.max(1, Number(typeof sp.pagina === "string" ? sp.pagina : 1) || 1);

  const [listRes, countsRes] = access.preview
    ? [
        { data: demoTickets(now).filter((t) => status === "all" || t.status === status), error: null },
        { data: DEMO_TICKET_COUNTS, error: null },
      ]
    : await Promise.all([listTickets(status, PAGE_SIZE, (page - 1) * PAGE_SIZE), getTicketCounts()]);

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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Suporte</h1>
        <p className="mt-1.5 text-sm text-slate-500">Pedidos de ajuda, erros e sugestões enviados pelos estudantes. A tua resposta aparece na página &quot;Ajuda&quot; de cada um.</p>
      </div>

      <nav aria-label="Estado" className="flex flex-wrap gap-1.5">
        {tabs.map(([key, label, n]) => (
          <Link
            key={key}
            href={`/admin/support?estado=${key}`}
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

      {listRes.error === "setup" ? (
        <ErrorState message="Executa o SQL 05 (supabase-config/sql/05_admin_extra.sql) para ativar o suporte." />
      ) : listRes.error ? (
        <ErrorState message="Não foi possível carregar os pedidos." />
      ) : (
        <>
          <TicketList tickets={tickets} nowIso={now.toISOString()} />
          {pages > 1 && (
            <div className="rounded-2xl bg-white ring-1 ring-slate-200/80">
              <Pagination page={page} pages={pages} href={(p) => `/admin/support?estado=${status}&pagina=${p}`} />
            </div>
          )}
        </>
      )}
    </>
  );
}
