"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { createClient } from "@/lib/supabase/client";
import { AUDIT_LABEL, ROLE_LABEL, type AdminArea, type AdminRole } from "@/lib/admin/types";
import type { Alerts } from "@/lib/admin/control";
import { ADMIN_NAV, ADMIN_NAV_GROUPS, allowed, isAdminActive } from "./nav";
import { AdminFeedbackProvider } from "./feedback";
import { CommandPalette } from "./CommandPalette";
import { RealtimeRefresh } from "@/components/RealtimeRefresh";

const COLLAPSED_KEY = "aulora-admin-collapsed";

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Sub-páginas que não estão na navegação (para os breadcrumbs). */
function subPage(pathname: string): string | null {
  if (/^\/admin\/users\/[^/]+$/.test(pathname)) return "Detalhe do utilizador";
  return null;
}

export function AdminShell({
  role,
  areas,
  preview,
  email,
  displayName,
  alerts,
  maintenanceActive = false,
  controlCenter = true,
  children,
}: {
  role: AdminRole;
  areas: AdminArea[];
  preview: boolean;
  email: string;
  displayName: string;
  alerts: Alerts | null;
  /** Modo de manutenção ligado nas Definições. */
  maintenanceActive?: boolean;
  /** false enquanto o SQL 18 não foi executado. */
  controlCenter?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPath, setDrawerPath] = useState(pathname);

  const groups = ADMIN_NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i, role, areas)) })).filter((g) => g.items.length);
  const current = ADMIN_NAV.find((n) => isAdminActive(pathname, n.href));
  const group = ADMIN_NAV_GROUPS.find((g) => g.items.some((i) => i === current));
  const detail = subPage(pathname);

  useEffect(() => {
    const id = requestAnimationFrame(() => setCollapsed(readCollapsed()));
    return () => cancelAnimationFrame(id);
  }, []);

  // A gaveta fecha ao mudar de página.
  if (drawerPath !== pathname) {
    setDrawerPath(pathname);
    if (drawerOpen) setDrawerOpen(false);
  }

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, c ? "0" : "1");
      } catch {
        /* sem armazenamento */
      }
      return !c;
    });
  }

  const ticketBadge = alerts?.tickets_open ?? 0;

  const nav = (compact: boolean) => (
    <nav aria-label="Administração" className="flex-1 space-y-5 overflow-y-auto px-3 py-4 [scrollbar-width:thin]">
      {groups.map((g) => (
        <div key={g.label}>
          {compact ? (
            <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden />
          ) : (
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{g.label}</p>
          )}
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const active = isAdminActive(pathname, item.href);
              const badge = item.href === "/admin/support" && ticketBadge > 0 ? ticketBadge : 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    title={compact ? item.label : undefined}
                    className={`relative flex items-center gap-3 rounded-xl py-2.5 text-sm font-medium transition ${compact ? "justify-center px-0" : "px-3"} ${
                      active ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {active && <span aria-hidden className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-eletrico-claro" />}
                    <Icon name={item.icon} size={18} className={active ? "text-eletrico-claro" : "text-slate-400"} />
                    {!compact && <span className="flex-1 truncate">{item.label}</span>}
                    {badge > 0 &&
                      (compact ? (
                        <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-eletrico" aria-label={`${badge} pedidos novos`} />
                      ) : (
                        <span className="rounded-full bg-eletrico px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white" aria-label={`${badge} pedidos novos`}>
                          {badge > 99 ? "99+" : badge}
                        </span>
                      ))}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const brand = (compact: boolean) => (
    <div className={`flex h-[72px] shrink-0 items-center gap-2.5 ${compact ? "justify-center px-2" : "px-5"}`}>
      {compact ? (
        <Link href="/admin" aria-label="AULORA Control Center" className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 font-display text-base font-bold">
          A
        </Link>
      ) : (
        <>
          <Logo href="/admin" tone="dark" />
          <span className="rounded-md bg-eletrico px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">Admin</span>
        </>
      )}
    </div>
  );

  return (
    <AdminFeedbackProvider>
      <div className="flex min-h-screen bg-nevoa text-noite">
        {/* Barra lateral (computador) */}
        <aside className={`sticky top-0 hidden h-screen shrink-0 flex-col bg-noite text-white transition-[width] duration-200 md:flex ${collapsed ? "w-[76px]" : "w-64"}`}>
          {brand(collapsed)}
          {!collapsed && <p className="-mt-3 px-5 pb-1 text-[11px] font-medium text-slate-400">Control Center</p>}
          {nav(collapsed)}
          <div className="space-y-1 border-t border-white/10 p-3">
            <button
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Expandir a barra lateral" : "Recolher a barra lateral"}
              className={`flex w-full items-center gap-2.5 rounded-xl py-2 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white ${collapsed ? "justify-center" : "px-3"}`}
            >
              <Icon name="panelLeft" size={17} /> {!collapsed && "Recolher"}
            </button>
            <Link
              href="/dashboard"
              title={collapsed ? "Voltar à plataforma" : undefined}
              className={`flex items-center gap-2.5 rounded-xl py-2 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white ${collapsed ? "justify-center" : "px-3"}`}
            >
              <Icon name="arrowRight" size={16} className="rotate-180" /> {!collapsed && "Voltar à plataforma"}
            </Link>
          </div>
        </aside>

        {/* Gaveta (telemóvel) */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu de administração">
            <button className="absolute inset-0 bg-noite/50" aria-label="Fechar menu" onClick={() => setDrawerOpen(false)} />
            <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-noite text-white shadow-xl">
              <div className="flex items-center justify-between pr-3">
                {brand(false)}
                <button onClick={() => setDrawerOpen(false)} aria-label="Fechar menu" className="rounded-lg p-2 text-slate-300 hover:bg-white/10">
                  <Icon name="close" size={18} />
                </button>
              </div>
              {nav(false)}
              <div className="border-t border-white/10 p-3">
                <Link href="/dashboard" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-300 hover:bg-white/5">
                  <Icon name="arrowRight" size={16} className="rotate-180" /> Voltar à plataforma
                </Link>
              </div>
            </aside>
          </div>
        )}

        <section className="min-w-0 flex-1">
          {maintenanceActive && (
            <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-400 px-5 py-2 text-center text-xs text-amber-950">
              <span className="font-semibold">Modo de manutenção ativo</span>
              <span>· os estudantes estão a ver o ecrã de manutenção; tu entras porque és da equipa.</span>
              <a href="/manutencao" target="_blank" rel="noopener" className="font-semibold underline underline-offset-2">
                Ver como estudante
              </a>
              {role === "super_admin" && (
                <Link href="/admin/settings" className="font-semibold underline underline-offset-2">
                  Desligar
                </Link>
              )}
            </div>
          )}
          {preview && (
            <div role="status" className="bg-amber-400 px-5 py-2 text-center text-xs font-semibold text-amber-950">
              Pré-visualização com dados de exemplo · nada é gravado. Entra com uma conta de admin para ver os dados reais.
            </div>
          )}
          {!controlCenter && !preview && (
            <div role="status" className="bg-sky-50 px-5 py-2 text-center text-xs text-sky-900">
              O Control Center completo (papéis, permissões, auditoria imutável, filtros) fica ativo depois de executar o <strong>SQL 18</strong>.
            </div>
          )}

          <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-lg">
            <div className="flex h-16 items-center gap-3 px-4 md:h-[72px] md:px-8">
              <button onClick={() => setDrawerOpen(true)} aria-label="Abrir menu" className="rounded-lg p-2 text-slate-600 hover:bg-nevoa md:hidden">
                <Icon name="menu" size={20} />
              </button>
              <nav aria-label="Localização" className="min-w-0 flex-1">
                <ol className="flex min-w-0 items-center gap-1.5 text-sm">
                  <li className="hidden shrink-0 text-slate-400 sm:block">Admin</li>
                  {group && (
                    <li className="hidden shrink-0 items-center gap-1.5 text-slate-400 sm:flex">
                      <Icon name="chevronRight" size={13} /> {group.label}
                    </li>
                  )}
                  <li className="flex min-w-0 items-center gap-1.5">
                    <Icon name="chevronRight" size={13} className="hidden shrink-0 text-slate-400 sm:block" />
                    {detail && current ? (
                      <Link href={current.href} className="truncate text-slate-500 hover:text-noite">
                        {current.label}
                      </Link>
                    ) : (
                      <span className="truncate font-semibold text-noite" aria-current="page">
                        {current?.label ?? "Administração"}
                      </span>
                    )}
                  </li>
                  {detail && (
                    <li className="flex min-w-0 items-center gap-1.5">
                      <Icon name="chevronRight" size={13} className="shrink-0 text-slate-400" />
                      <span className="truncate font-semibold text-noite" aria-current="page">
                        {detail}
                      </span>
                    </li>
                  )}
                </ol>
              </nav>
              {areas.includes("users") && <GlobalSearch />}
              <button
                onClick={() => window.dispatchEvent(new Event("aulora-admin-palette"))}
                aria-label="Abrir comandos (Ctrl + K)"
                title="Comandos (Ctrl + K)"
                className="hidden h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-slate-500 ring-1 ring-slate-200 transition hover:bg-nevoa sm:flex"
              >
                <Icon name="terminal" size={15} /> <kbd className="font-sans">Ctrl K</kbd>
              </button>
              <AlertsMenu alerts={alerts} areas={areas} />
              <ProfileMenu role={role} email={email} displayName={displayName} preview={preview} />
            </div>
          </header>

          <div key={pathname} className="animate-fade-up mx-auto max-w-7xl space-y-8 p-4 sm:p-6 md:p-8 lg:p-10">
            {children}
          </div>
        </section>
      </div>
      <CommandPalette role={role} areas={areas} />
      {/* Alterações de outros admins (definições, anúncios) aparecem sem recarregar. */}
      {!preview && <RealtimeRefresh />}
    </AdminFeedbackProvider>
  );
}

/* Pesquisa global: utilizadores por nome ou email. */
function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) router.push(`/admin/users?q=${encodeURIComponent(q.trim())}`);
      }}
      className="relative hidden lg:block"
    >
      <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Procurar utilizador…"
        aria-label="Procurar utilizador por nome ou email"
        className="h-10 w-64 rounded-xl border border-slate-200 bg-nevoa/60 pl-9 pr-3 text-sm outline-none transition focus:border-eletrico focus:bg-white"
      />
    </form>
  );
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

/* Alertas administrativos: pedidos por tratar, falhas da AI e alterações críticas. */
function AlertsMenu({ alerts, areas }: { alerts: Alerts | null; areas: AdminArea[] }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const items: { href: string; text: string; tone: "red" | "amber" | "blue" }[] = [];
  if (alerts) {
    if ((alerts.tickets_urgent ?? 0) > 0) items.push({ href: "/admin/support?prioridade=urgent", text: `${alerts.tickets_urgent} pedido(s) urgente(s) ou de prioridade alta`, tone: "red" });
    if ((alerts.tickets_mine ?? 0) > 0) items.push({ href: "/admin/support?atribuido=me", text: `${alerts.tickets_mine} pedido(s) atribuído(s) a ti`, tone: "blue" });
    if ((alerts.tickets_open ?? 0) > 0) items.push({ href: "/admin/support", text: `${alerts.tickets_open} pedido(s) novo(s) por responder`, tone: "blue" });
    const total = alerts.ai_total_1h ?? 0;
    const failed = alerts.ai_failed_1h ?? 0;
    if (failed > 0 && total > 0 && failed / total >= 0.2)
      items.push({ href: "/admin/ai", text: `AI: ${failed} de ${total} pedidos falharam na última hora`, tone: failed / total >= 0.5 ? "red" : "amber" });
    for (const c of alerts.critical_recent ?? [])
      items.push({ href: "/admin/audit", text: `${AUDIT_LABEL[c.action] ?? c.action}${c.target ? ` · ${c.target}` : ""}${c.actor ? ` — por ${c.actor}` : ""}`, tone: "amber" });
  }
  const urgent = items.filter((i) => i.tone !== "blue").length;
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Alertas${items.length ? ` (${items.length})` : ""}`}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 ring-1 ring-slate-200 transition hover:bg-nevoa"
      >
        <Icon name="bell" size={18} />
        {items.length > 0 && <span className={`absolute right-2 top-2 h-2 w-2 rounded-full ${urgent ? "bg-red-500" : "bg-eletrico"}`} />}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-40 w-[min(92vw,360px)] rounded-2xl bg-white p-2 shadow-xl ring-1 ring-slate-200">
          <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Alertas</p>
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-slate-500">{alerts ? "Tudo calmo. Sem alertas." : areas.length ? "Alertas disponíveis depois do SQL 18." : "Sem alertas."}</p>
          ) : (
            <ul>
              {items.map((i, k) => (
                <li key={k}>
                  <Link href={i.href} onClick={() => setOpen(false)} className="flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-nevoa">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${i.tone === "red" ? "bg-red-500" : i.tone === "amber" ? "bg-amber-400" : "bg-eletrico"}`} />
                    <span className="leading-5">{i.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ role, email, displayName, preview }: { role: AdminRole; email: string; displayName: string; preview: boolean }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const initials = (displayName || email).split(/[\s.@_-]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "A";

  async function logout() {
    if (busy || preview) return;
    setBusy(true);
    const { error } = await supabase.auth.signOut();
    if (error) return setBusy(false);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Menu do perfil" className="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-nevoa">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-noite text-xs font-semibold text-white">{initials}</span>
        <span className="hidden text-left leading-tight xl:block">
          <span className="block max-w-[140px] truncate text-sm font-semibold">{displayName || email}</span>
          <span className="block text-[11px] text-slate-500">{ROLE_LABEL[role]}</span>
        </span>
        <Icon name="chevronDown" size={14} className="hidden text-slate-400 xl:block" />
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-40 w-64 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-slate-200">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{displayName || email}</p>
            <p className="truncate text-xs text-slate-500">{email}</p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-md bg-noite px-2 py-0.5 text-[11px] font-semibold text-white">
              <Icon name="shield" size={11} /> {ROLE_LABEL[role]}
            </span>
          </div>
          <div className="my-1 h-px bg-slate-100" />
          <Link href="/dashboard/profile" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-nevoa">
            <Icon name="user" size={15} /> O meu perfil
          </Link>
          <Link href="/admin-2fa" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-nevoa">
            <Icon name="lock" size={15} /> Verificação em dois passos
          </Link>
          <Link href="/dashboard" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-nevoa">
            <Icon name="arrowRight" size={15} className="rotate-180" /> Voltar à plataforma
          </Link>
          <div className="my-1 h-px bg-slate-100" />
          <button onClick={logout} disabled={busy || preview} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50">
            <Icon name="logout" size={15} /> {busy ? "A terminar…" : "Terminar sessão"}
          </button>
        </div>
      )}
    </div>
  );
}
