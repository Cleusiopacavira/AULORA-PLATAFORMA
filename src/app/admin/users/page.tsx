import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin/access";
import { listUsers } from "@/lib/admin/queries";
import { demoUsers } from "@/lib/admin/demo";
import { USER_FILTERS, type UserFilter } from "@/lib/admin/types";
import { Card, ErrorState, Pagination, UserBadges, formatDate, initials, number, relativeTime } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";

export const metadata = { title: "Utilizadores" };

const PAGE_SIZE = 25;

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const access = await requireAdmin();
  if (access.status !== "ok") return null;
  const sp = await searchParams;
  await connection();
  const now = new Date();

  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const filter: UserFilter = typeof sp.filtro === "string" && sp.filtro in USER_FILTERS ? (sp.filtro as UserFilter) : "all";
  const page = Math.max(1, Number(typeof sp.pagina === "string" ? sp.pagina : 1) || 1);

  let result;
  if (access.preview) {
    const all = demoUsers(now).filter(
      (u) =>
        (!q || `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase())) &&
        (filter === "all" ||
          (filter === "confirmed" && u.email_confirmed_at) ||
          (filter === "unconfirmed" && !u.email_confirmed_at) ||
          (filter === "suspended" && u.suspended) ||
          (filter === "admins" && u.role) ||
          (filter === "active7" && u.last_sign_in_at))
    );
    result = { data: all.map((u) => ({ ...u, total_count: all.length })), error: null };
  } else {
    result = await listUsers({ search: q, filter, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  }

  const users = result.data ?? [];
  const total = users[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (params: { q?: string; filtro?: string; pagina?: number }) => {
    const u = new URLSearchParams();
    const nq = params.q ?? q;
    const nf = params.filtro ?? filter;
    if (nq) u.set("q", nq);
    if (nf !== "all") u.set("filtro", nf);
    if (params.pagina && params.pagina > 1) u.set("pagina", String(params.pagina));
    const s = u.toString();
    return `/admin/users${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Utilizadores</h1>
          <p className="mt-1.5 text-sm text-slate-500">Pesquisa, consulta e gere as contas da plataforma.</p>
        </div>
        {/* <a> normal de propósito: é um ficheiro para descarregar, não uma página da app. */}
        <a
          download
          href="/admin/users/export"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-noite ring-1 ring-inset ring-slate-200 transition hover:bg-nevoa"
        >
          <Icon name="arrowRight" size={15} className="rotate-90" /> Exportar CSV
        </a>
      </div>

      <div className="space-y-3">
        <form action="/admin/users" className="flex gap-2" role="search">
          {filter !== "all" && <input type="hidden" name="filtro" value={filter} />}
          <label htmlFor="q" className="sr-only">
            Pesquisar por nome ou email
          </label>
          <div className="relative flex-1">
            <input
              id="q"
              name="q"
              defaultValue={q}
              placeholder="Pesquisar por nome ou email…"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-4 pr-4 text-sm outline-none transition focus:border-eletrico focus:ring-4 focus:ring-eletrico/15"
            />
          </div>
          <button type="submit" className="h-11 rounded-xl bg-noite px-5 text-sm font-semibold text-white transition hover:bg-noite-800">
            Pesquisar
          </button>
        </form>

        <nav aria-label="Filtros" className="flex flex-wrap gap-1.5">
          {Object.entries(USER_FILTERS).map(([key, label]) => (
            <Link
              key={key}
              href={href({ filtro: key, pagina: 1 })}
              aria-current={filter === key ? "true" : undefined}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                filter === key ? "bg-noite text-white" : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-nevoa"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {result.error ? (
        <ErrorState message="Não foi possível carregar os utilizadores." />
      ) : (
        <Card>
          <div className="flex items-center justify-between px-5 py-3 text-sm text-slate-500">
            <span>
              <span className="font-semibold text-noite">{number(total)}</span> {total === 1 ? "utilizador" : "utilizadores"}
              {q && <> para &quot;{q}&quot;</>}
            </span>
            {(q || filter !== "all") && (
              <Link href="/admin/users" className="font-medium text-eletrico hover:underline">
                Limpar filtros
              </Link>
            )}
          </div>

          {users.length === 0 ? (
            <p className="border-t border-slate-100 px-5 py-14 text-center text-sm text-slate-500">Nenhum utilizador encontrado.</p>
          ) : (
            <>
              {/* Computador: tabela */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-semibold">Utilizador</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Estado</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Instituição</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Registo</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Último acesso</th>
                      <th scope="col" className="px-5 py-3"><span className="sr-only">Abrir</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id} className="group transition hover:bg-nevoa/60">
                        <td className="px-5 py-3">
                          <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-aurora-50 text-xs font-semibold text-eletrico">
                              {initials(u.full_name, u.email)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-medium group-hover:text-eletrico">{u.full_name || "Sem nome"}</span>
                              <span className="block truncate text-xs text-slate-500">{u.email}</span>
                            </span>
                          </Link>
                        </td>
                        <td className="px-3 py-3"><UserBadges role={u.role} suspended={u.suspended} confirmed={Boolean(u.email_confirmed_at)} /></td>
                        <td className="max-w-48 truncate px-3 py-3 text-slate-600">{u.institution || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">{formatDate(u.created_at)}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">{relativeTime(u.last_sign_in_at, now)}</td>
                        <td className="px-5 py-3 text-right">
                          <Link href={`/admin/users/${u.id}`} aria-label={`Abrir ${u.email}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white hover:text-noite">
                            <Icon name="chevronRight" size={16} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Telemóvel: lista */}
              <ul className="divide-y divide-slate-100 border-t border-slate-100 md:hidden">
                {users.map((u) => (
                  <li key={u.id}>
                    <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3 px-5 py-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-aurora-50 text-xs font-semibold text-eletrico">
                        {initials(u.full_name, u.email)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{u.full_name || u.email}</span>
                        <span className="block truncate text-xs text-slate-500">{u.email}</span>
                        <span className="mt-1 block"><UserBadges role={u.role} suspended={u.suspended} confirmed={Boolean(u.email_confirmed_at)} /></span>
                      </span>
                      <Icon name="chevronRight" size={16} className="text-slate-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Pagination page={page} pages={pages} href={(p) => href({ pagina: p })} />
        </Card>
      )}
    </>
  );
}
