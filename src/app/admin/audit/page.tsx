import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin/access";
import { listAudit } from "@/lib/admin/queries";
import { demoAudit } from "@/lib/admin/demo";
import { AUDIT_LABEL, ROLE_LABEL, type AdminRole } from "@/lib/admin/types";
import { Card, ErrorState, Pagination, formatDateTime, relativeTime } from "@/components/admin/ui";

export const metadata = { title: "Auditoria" };

const PAGE_SIZE = 50;

/** Detalhe legível de cada ação (motivo, papel, título do anúncio). */
function detail(action: string, d: Record<string, unknown>): string {
  if (action === "user.suspend" && typeof d.reason === "string" && d.reason) return `Motivo: ${d.reason}`;
  if (action === "user.role" && typeof d.role === "string") return d.role === "none" ? "Passou a estudante" : `Passou a ${ROLE_LABEL[d.role as AdminRole] ?? d.role}`;
  if (action.startsWith("announcement.") && typeof d.title === "string") return `"${d.title}"`;
  return "";
}

export default async function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const access = await requireAdmin();
  if (access.status !== "ok") return null;
  const sp = await searchParams;
  await connection();
  const now = new Date();
  const page = Math.max(1, Number(typeof sp.pagina === "string" ? sp.pagina : 1) || 1);

  const result = access.preview ? { data: demoAudit(now), error: null } : await listAudit(PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const rows = result.data ?? [];
  const pages = Math.max(1, Math.ceil((rows[0]?.total_count ?? 0) / PAGE_SIZE));

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Auditoria</h1>
        <p className="mt-1.5 text-sm text-slate-500">Registo de todas as ações feitas no painel de admin. Não pode ser alterado nem apagado.</p>
      </div>

      {result.error ? (
        <ErrorState message="Não foi possível carregar o registo de auditoria." />
      ) : (
        <Card>
          {rows.length === 0 ? (
            <p className="px-5 py-14 text-center text-sm text-slate-500">Ainda não há ações registadas.</p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {rows.map((r) => {
                const extra = detail(r.action, r.details ?? {});
                const danger = r.action === "user.delete" || r.action === "user.suspend";
                return (
                  <li key={r.id} className="flex gap-4 px-5 py-4">
                    <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${danger ? "bg-red-500" : "bg-eletrico"}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">
                        <span className="font-semibold">{r.actor_email ?? "Admin removido"}</span>{" "}
                        <span className="text-slate-600">{(AUDIT_LABEL[r.action] ?? r.action).toLowerCase()}</span>
                        {r.target_email && (
                          <>
                            {" "}de <span className="font-medium">{r.target_email}</span>
                          </>
                        )}
                      </p>
                      {extra && <p className="mt-0.5 truncate text-xs text-slate-500">{extra}</p>}
                    </div>
                    <time dateTime={r.created_at} title={formatDateTime(r.created_at)} className="shrink-0 text-xs text-slate-400">
                      {relativeTime(r.created_at, now)}
                    </time>
                  </li>
                );
              })}
            </ol>
          )}
          <Pagination page={page} pages={pages} href={(p) => `/admin/audit?pagina=${p}`} />
        </Card>
      )}
    </>
  );
}
