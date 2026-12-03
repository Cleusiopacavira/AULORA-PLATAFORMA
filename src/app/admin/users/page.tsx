import Link from "next/link";
import { connection } from "next/server";
import { requireArea } from "@/lib/admin/access";
import { listUsers } from "@/lib/admin/queries";
import { listInstitutions, listUsers2 } from "@/lib/admin/control";
import { demoUsers } from "@/lib/admin/demo";
import { USER_FILTERS, USER_SORTS, type UserFilter, type UserSort } from "@/lib/admin/types";
import { Card, ErrorState, PageHeader, Pagination, UserBadges, formatDate, initials, number, relativeTime } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";

export const metadata = { title: "Utilizadores" };

const PAGE_SIZE = 25;

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const access = await requireArea("users");
  const sp = await searchParams;
  await connection();
  const now = new Date();

  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const filter: UserFilter = typeof sp.filtro === "string" && sp.filtro in USER_FILTERS ? (sp.filtro as UserFilter) : "all";
  const page = Math.max(1, Number(typeof sp.pagina === "string" ? sp.pagina : 1) || 1);
  const sort: UserSort = typeof sp.ordem === "string" && sp.ordem in USER_SORTS ? (sp.ordem as UserSort) : "created_desc";
  const inst = typeof sp.inst === "string" ? sp.inst.slice(0, 150) : "";
  const advanced = access.controlCenter;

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
    result = { data: all.map((u) => ({ ...u, last_active: u.last_sign_in_at?.slice(0, 10) ?? null, total_count: all.length })), error: null };
  } else if (advanced) {
    result = await listUsers2({ search: q, filter, institution: inst, sort, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  } else {
    const old = await listUsers({ search: q, filter: filter === "inactive30" ? "all" : filter, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
    result = old.data ? { data: old.data.map((u) => ({ ...u, last_active: null as string | null })), error: null } : old;
  }
  const institutions = access.preview || !advanced ? [] : ((await listInstitutions()).data ?? []);

  const users = result.data ?? [];
  const total = users[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (params: { q?: string; filtro?: string; pagina?: number }) => {
    const u = new URLSearchParams();
    const nq = params.q ?? q;
    const nf = params.filtro ?? filter;
    if (nq) u.set("q", nq);
    if (nf !== "all") u.set("filtro", nf);
    if (inst) u.set("inst", inst);
    if (sort !== "created_desc") u.set("ordem", sort);
    if (params.pagina && params.pagina > 1) u.set("pagina", String(params.pagina));
    const s = u.toString();
    return `/admin/users${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Utilizadores"
        description="Pesquisa, consulta e gere as contas da plataforma. Ativo = abriu o painel; registado não é o mesmo que ativo."
        actions={
          /* <a> normal de propósito: é um ficheiro para descarregar, não uma página da app. */
          <a
            download
            href="/admin/users/export"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-noite ring-1 ring-inset ring-slate-200 transition hover:bg-nevoa"
          >
            <Icon name="download" size={15} /> Exportar CSV
          </a>
        }
      />

      <div className="space-y-3">
        <form action="/admin/users" className="flex flex-wrap gap-2" role="search">
          {filter !== "all" && <input type="hidden" name="filtro" value={filter} />}
          <label htmlFor="q" className="sr-only">
            Pesquisar por nome ou email
          </label>
          <div className="relative min-w-[220px] flex-1">
            <input
              id="q"
              name="q"
              defaultValue={q}
              placeholder="Pesquisar por nome ou email…"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-4 pr-4 text-sm outline-none transition focus:border-eletrico focus:ring-4 focus:ring-eletrico/15"
            />
          </div>
          {advanced && (
            <>
              <label className="sr-only" htmlFor="inst">
                Instituição
              </label>
              <select id="inst" name="inst" defaultValue={inst} className="h-11 max-w-[220px] rounded-xl border border-slate-200 bg-white px-3 text-sm">
                <option value="">Todas as instituições</option>
                {institutions.map((i) => (
                  <option key={i.name} value={i.name === "Sem instituição" ? "sem" : i.name}>
                    {i.name} ({number(i.users)})
                  </option>
                ))}
              </select>
              <label className="sr-only" htmlFor="ordem">
                Ordenar
              </label>
              <select id="ordem" name="ordem" defaultValue={sort} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
                {Object.entries(USER_SORTS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </>
          )}
          <button type="submit" className="h-11 rounded-xl bg-noite px-5 text-sm font-semibold text-white transition hover:bg-noite-800">
            Aplicar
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
            {(q || filter !== "all" || inst || sort !== "created_desc") && (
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
              <div className="hidden relative overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-semibold">Utilizador</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Estado</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Instituição</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Registo</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Último login</th>
                      {advanced && <th scope="col" className="px-3 py-3 font-semibold">Última atividade</th>}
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
                        {advanced && <td className="whitespace-nowrap px-3 py-3 text-slate-600">{u.last_active ? formatDate(`${u.last_active}T12:00:00Z`) : "—"}</td>}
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
