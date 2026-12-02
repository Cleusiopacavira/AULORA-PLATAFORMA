import { connection } from "next/server";
import { requireArea } from "@/lib/admin/access";
import { listAudit } from "@/lib/admin/queries";
import { searchAudit } from "@/lib/admin/control";
import { demoAudit } from "@/lib/admin/demo";
import { AREA_LABEL, AUDIT_LABEL, ROLE_LABEL, type AdminArea, type AdminRole } from "@/lib/admin/types";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Pagination, formatDateTime, relativeTime } from "@/components/admin/ui";

export const metadata = { title: "Auditoria" };

const PAGE_SIZE = 50;

/** Grupos de ações para o filtro. */
const GROUPS: [string, string][] = [
  ["", "Todas as ações"],
  ["user", "Contas (suspensão, papel, perfil, apagar)"],
  ["admin", "Administração (entradas, permissões)"],
  ["security", "Segurança (sessões, recuperação)"],
  ["settings", "Definições e configuração"],
  ["announcement", "Anúncios"],
  ["push", "Notificações"],
  ["ticket", "Suporte"],
  ["note", "Notas internas"],
  ["kamba", "Moderação do Kamba"],
];

const RESOURCE: Record<string, string> = {
  user: "Conta",
  users: "Utilizadores",
  admin: "Administração",
  security: "Segurança",
  settings: "Definições",
  announcement: "Anúncio",
  push: "Notificação",
  ticket: "Suporte",
  note: "Nota interna",
  kamba: "Kamba",
};

/** Detalhe legível de cada ação (motivo, papel, áreas, título). */
function detail(action: string, d: Record<string, unknown>): string {
  if (action === "user.suspend" && typeof d.reason === "string" && d.reason) return `Motivo: ${d.reason}`;
  if (action === "user.role" && typeof d.role === "string") return d.role === "none" ? "Passou a estudante" : `Passou a ${ROLE_LABEL[d.role as AdminRole] ?? d.role}`;
  if (action === "admin.permissions") {
    const p = d.permissions;
    return Array.isArray(p) ? `Áreas: ${p.length ? p.map((a) => AREA_LABEL[a as AdminArea] ?? a).join(", ") : "nenhuma"}` : "Áreas: todas";
  }
  if (action === "security.sessions_revoked" && typeof d.sessions === "number") return `${d.sessions} sessão(ões) terminada(s)`;
  if (action === "settings.update" && typeof d.key === "string") return `Definição: ${d.key}`;
  if (action === "ticket.update" && typeof d.status === "string") return `Estado: ${d.status}${d.replied ? " · com resposta" : ""}`;
  if (action.startsWith("announcement.") && typeof d.title === "string") return `"${d.title}"${typeof d.audience === "string" && d.audience !== "todos" ? ` · ${d.audience}` : ""}`;
  return "";
}

export default async function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const access = await requireArea("audit");
  const sp = await searchParams;
  await connection();
  const now = new Date();
  const page = Math.max(1, Number(typeof sp.pagina === "string" ? sp.pagina : 1) || 1);
  const action = typeof sp.acao === "string" && GROUPS.some(([k]) => k === sp.acao) ? sp.acao : "";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const from = typeof sp.de === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.de) ? sp.de : "";
  const to = typeof sp.ate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.ate) ? sp.ate : "";
  const advanced = access.controlCenter;

  const result = access.preview
    ? { data: demoAudit(now).map((r) => ({ ...r, resource: r.action.split(".")[0], result: "success", critical: ["user.role", "user.delete"].includes(r.action) })), error: null }
    : advanced
      ? await searchAudit({
          action,
          search: q,
          from: from ? `${from}T00:00:00+01:00` : undefined,
          // "até" inclui o próprio dia
          to: to ? new Date(new Date(`${to}T00:00:00+01:00`).getTime() + 86_400_000).toISOString() : undefined,
          limit: PAGE_SIZE,
          offset: (page - 1) * PAGE_SIZE,
        })
      : await listAudit(PAGE_SIZE, (page - 1) * PAGE_SIZE).then((r) => (r.data ? { data: r.data.map((x) => ({ ...x, resource: x.action.split(".")[0], result: "success", critical: false })), error: null } : r));
  const rows = result.data ?? [];
  const total = rows[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (action) u.set("acao", action);
    if (q) u.set("q", q);
    if (from) u.set("de", from);
    if (to) u.set("ate", to);
    if (p > 1) u.set("pagina", String(p));
    return `/admin/audit${u.size ? `?${u}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Auditoria"
        description="Registo de todas as ações administrativas. É só de acréscimo: ninguém o pode alterar nem apagar a partir do painel (protegido na base de dados)."
      />

      {advanced && (
        <form action="/admin/audit" role="search" className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium text-slate-500">
            Ação
            <select name="acao" defaultValue={action} className="mt-1 block h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">
              {GROUPS.map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-[200px] flex-1 text-xs font-medium text-slate-500">
            Pesquisa (email ou detalhe)
            <input name="q" defaultValue={q} className="mt-1 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" />
          </label>
          <label className="text-xs font-medium text-slate-500">
            De
            <input type="date" name="de" defaultValue={from} className="mt-1 block h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
          </label>
          <label className="text-xs font-medium text-slate-500">
            Até
            <input type="date" name="ate" defaultValue={to} className="mt-1 block h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
          </label>
          <button className="h-10 rounded-xl bg-noite px-4 text-sm font-semibold text-white hover:bg-noite-800">Filtrar</button>
        </form>
      )}

      {result.error ? (
        <ErrorState message="Não foi possível carregar o registo de auditoria." />
      ) : (
        <Card>
          <p className="px-5 py-3 text-sm text-slate-500">
            <span className="font-semibold text-noite">{total.toLocaleString("pt-PT")}</span> registo(s)
          </p>
          {rows.length === 0 ? (
            <EmptyState icon="history" title="Sem registos" text={action || q || from || to ? "Nenhum registo corresponde aos filtros." : "Ainda não há ações registadas."} />
          ) : (
            <ol className="divide-y divide-slate-100 border-t border-slate-100">
              {rows.map((r) => {
                const extra = detail(r.action, r.details ?? {});
                const danger = r.action === "user.delete" || r.action === "user.suspend";
                return (
                  <li key={r.id} className="flex gap-4 px-5 py-4">
                    <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${danger ? "bg-red-500" : r.critical ? "bg-amber-400" : "bg-eletrico"}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">
                        <span className="font-semibold">{r.actor_email ?? "Conta removida"}</span>{" "}
                        <span className="text-slate-600">{(AUDIT_LABEL[r.action] ?? r.action).toLowerCase()}</span>
                        {r.target_email && r.action !== "admin.login" && (
                          <>
                            {" "}— <span className="font-medium">{r.target_email}</span>
                          </>
                        )}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <Badge>{RESOURCE[r.resource] ?? r.resource}</Badge>
                        {r.critical && <Badge tone="amber">Crítica</Badge>}
                        {r.result !== "success" && <Badge tone="red">{r.result}</Badge>}
                        {extra && <span className="truncate">{extra}</span>}
                      </p>
                    </div>
                    <time dateTime={r.created_at} title={formatDateTime(r.created_at)} className="shrink-0 text-right text-xs text-slate-400">
                      {relativeTime(r.created_at, now)}
                      <span className="block">{formatDateTime(r.created_at)}</span>
                    </time>
                  </li>
                );
              })}
            </ol>
          )}
          <Pagination page={page} pages={pages} href={qs} />
        </Card>
      )}
    </>
  );
}
