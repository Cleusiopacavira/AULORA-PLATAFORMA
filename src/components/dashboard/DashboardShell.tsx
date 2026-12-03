"use client";

import { ActivityPing } from "./ActivityPing";
import { RealtimeRefresh } from "@/components/RealtimeRefresh";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { DASHBOARD_NAV, NAV_GROUPS, activeGroup, isActive, type NavGroupId, type NavItem } from "./nav";
import { AnnouncementBanner } from "./AnnouncementBanner";
import { NotificationBell } from "./NotificationBell";

type DashboardShellProps = {
  displayName: string;
  email: string;
  /** Data de hoje já formatada no servidor (fuso de Luanda), ex.: "sábado, 28 de novembro". */
  todayLabel: string;
  /** Modo de pré-visualização sem conta (só em desenvolvimento). */
  preview?: boolean;
  /** Mostra o link para o painel de administração. */
  isAdmin?: boolean;
  announcements?: { id: string; title: string; body: string; level: "info" | "warning" | "success" }[];
  /** Manutenção ligada (só chega aqui um admin: os estudantes veem o ecrã de manutenção). */
  maintenanceActive?: boolean;
  /** Entradas do menu escondidas. */
  hiddenHrefs?: string[];
  /** Módulos desligados pelo admin: continuam no menu, com o selo do motivo (abrem a página de estado). */
  offline?: Record<string, "maintenance" | "update">;
  children: ReactNode;
};

const COLLAPSED_KEY = "aulora-sidebar-collapsed";
const CLOSED_GROUPS_KEY = "aulora-sidebar-closed-groups";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "A";
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeStorage(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* modo privado: sem memória */
  }
}

function OfflineChip({ kind }: { kind: "maintenance" | "update" }) {
  return kind === "update" ? (
    <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">Atualização</span>
  ) : (
    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">Manutenção</span>
  );
}

function Badge({ kind }: { kind: NonNullable<NavItem["badge"]> }) {
  return kind === "AI" ? (
    <span className="rounded-md bg-noite px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white">AI</span>
  ) : (
    <span className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-eletrico ring-1 ring-inset ring-eletrico/30">Novo</span>
  );
}

/** Lista de categorias e módulos (barra lateral e gaveta do telemóvel). */
function SidebarNav({
  nav,
  pathname,
  collapsed,
  closedGroups,
  onToggleGroup,
  isAdmin,
  offline = {},
}: {
  offline?: Record<string, "maintenance" | "update">;
  nav: NavItem[];
  pathname: string;
  collapsed: boolean;
  closedGroups: NavGroupId[];
  onToggleGroup: (g: NavGroupId) => void;
  isAdmin: boolean;
}) {
  const current = activeGroup(pathname);
  return (
    <div className={collapsed ? "space-y-3" : "space-y-1"}>
      {NAV_GROUPS.map((group) => {
        const items = nav.filter((item) => item.group === group.id);
        if (!items.length) return null;
        // A categoria do módulo aberto fica sempre expandida.
        const open = collapsed || group.id === current || !closedGroups.includes(group.id);
        return (
          <div key={group.id}>
            {collapsed ? (
              <div aria-hidden className="mx-auto mb-2 h-px w-8 bg-slate-200 first:hidden" />
            ) : (
              <button
                type="button"
                onClick={() => onToggleGroup(group.id)}
                aria-expanded={open}
                disabled={group.id === current}
                className="flex w-full items-center justify-between rounded-lg px-3 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 transition hover:text-slate-600 disabled:cursor-default disabled:hover:text-slate-400"
              >
                {group.label}
                {group.id !== current && <Icon name="chevronDown" size={13} className={`transition ${open ? "" : "-rotate-90"}`} />}
              </button>
            )}
            {open && (
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        title={collapsed ? item.label : undefined}
                        className={`relative flex items-center rounded-xl text-sm font-medium transition ${
                          collapsed ? "mx-auto h-11 w-11 justify-center" : "gap-3 px-3 py-2.5"
                        } ${active ? "bg-aurora-50 text-eletrico" : "text-slate-600 hover:bg-nevoa hover:text-noite"}`}
                      >
                        {active && !collapsed && <span aria-hidden className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-eletrico" />}
                        <Icon name={item.icon} size={18} className={active ? "text-eletrico" : "text-slate-400"} />
                        {collapsed ? <span className="sr-only">{item.label}</span> : <span className="flex-1">{item.label}</span>}
                        {!collapsed && offline[item.href] ? <OfflineChip kind={offline[item.href]} /> : !collapsed && item.badge && <Badge kind={item.badge} />}
                        {collapsed && offline[item.href] && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400" />}
                        {offline[item.href] && <span className="sr-only">({offline[item.href] === "update" ? "em atualização" : "em manutenção"})</span>}
                      </Link>
                    </li>
                  );
                })}
                {group.id === "account" && isAdmin && (
                  <li>
                    <Link
                      href="/admin"
                      title={collapsed ? "Painel admin" : undefined}
                      className={`flex items-center rounded-xl text-sm font-medium text-slate-600 transition hover:bg-nevoa hover:text-noite ${
                        collapsed ? "mx-auto h-11 w-11 justify-center" : "gap-3 px-3 py-2.5"
                      }`}
                    >
                      <Icon name="shield" size={18} className="text-slate-400" />
                      {collapsed ? (
                        <span className="sr-only">Painel admin</span>
                      ) : (
                        <>
                          <span className="flex-1">Painel admin</span>
                          <Icon name="arrowRight" size={14} className="text-slate-300" />
                        </>
                      )}
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function DashboardShell({
  displayName,
  email,
  todayLabel,
  preview = false,
  isAdmin = false,
  announcements = [],
  maintenanceActive = false,
  hiddenHrefs = [],
  offline = {},
  children,
}: DashboardShellProps) {
  const nav = DASHBOARD_NAV.filter((item) => !hiddenHrefs.includes(item.href));
  const mobileNav = nav.filter((item) => item.mobile);
  const router = useRouter();
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [loggingOut, setLoggingOut] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [closedGroups, setClosedGroups] = useState<NavGroupId[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPath, setDrawerPath] = useState(pathname);

  // Preferências da barra lateral (só no browser, depois de montar).
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setCollapsed(readStorage(COLLAPSED_KEY, false));
      setClosedGroups(readStorage<NavGroupId[]>(CLOSED_GROUPS_KEY, []));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  // A gaveta fecha ao mudar de página.
  if (drawerPath !== pathname) {
    setDrawerPath(pathname);
    if (drawerOpen) setDrawerOpen(false);
  }

  // Gaveta aberta: Escape fecha e a página por trás não desliza.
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

  // Se a sessão terminar noutro separador, sai também daqui.
  useEffect(() => {
    if (preview) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        router.replace("/login");
        router.refresh();
      }
    });
    return () => subscription.unsubscribe();
  }, [supabase, router, preview]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    const { error } = await supabase.auth.signOut();
    if (error) {
      setLoggingOut(false);
      return;
    }
    router.replace("/login");
    router.refresh();
  }

  function toggleCollapsed() {
    setCollapsed((c) => {
      writeStorage(COLLAPSED_KEY, !c);
      return !c;
    });
  }

  function toggleGroup(g: NavGroupId) {
    setClosedGroups((list) => {
      const next = list.includes(g) ? list.filter((x) => x !== g) : [...list, g];
      writeStorage(CLOSED_GROUPS_KEY, next);
      return next;
    });
  }

  const current = DASHBOARD_NAV.find((item) => isActive(pathname, item.href));
  const onAi = current?.href === "/dashboard/ai";
  const avatar = initials(displayName);

  const userCard = (compact: boolean) => (
    <div className={`flex items-center rounded-xl ${compact ? "flex-col gap-2 py-2" : "gap-3 p-2"}`}>
      <Link
        href="/dashboard/profile"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-noite font-display text-sm font-semibold text-white"
        aria-label="Abrir o perfil"
        title={compact ? displayName : undefined}
      >
        {avatar}
      </Link>
      {!compact && (
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{displayName}</p>
          <p className="truncate text-xs text-slate-400">{email}</p>
        </div>
      )}
      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        aria-label="Terminar sessão"
        title="Terminar sessão"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
      >
        <Icon name="logout" size={17} />
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-nevoa text-noite">
      {!preview && <ActivityPing />}
      {!preview && <RealtimeRefresh />}
      {/* ===== Barra lateral (computador), recolhível ===== */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200/80 bg-white transition-[width] duration-200 md:flex ${
          collapsed ? "w-[76px]" : "w-64"
        }`}
      >
        <div className={`flex h-[72px] items-center ${collapsed ? "justify-center" : "justify-between pl-6 pr-3"}`}>
          {!collapsed && <Logo href="/dashboard" />}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expandir a barra lateral" : "Recolher a barra lateral"}
            title={collapsed ? "Expandir" : "Recolher"}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-nevoa hover:text-noite"
          >
            <Icon name="panelLeft" size={18} />
          </button>
        </div>

        <nav aria-label="Navegação principal" className={`flex-1 overflow-y-auto pb-4 ${collapsed ? "px-2" : "px-3"}`}>
          <SidebarNav nav={nav} pathname={pathname} collapsed={collapsed} closedGroups={closedGroups} onToggleGroup={toggleGroup} isAdmin={isAdmin} offline={offline} />
        </nav>

        <div className="border-t border-slate-100 p-3">{userCard(collapsed)}</div>
      </aside>

      {/* ===== Gaveta (telemóvel) ===== */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Fechar o menu" onClick={() => setDrawerOpen(false)} className="animate-fade-in absolute inset-0 bg-tinta/40 backdrop-blur-sm" />
          <div className="animate-slide-in-left absolute inset-y-0 left-0 flex w-[min(20rem,86vw)] flex-col bg-white shadow-2xl">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo href="/dashboard" size="sm" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fechar o menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-nevoa"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <nav aria-label="Navegação principal (menu)" className="flex-1 overflow-y-auto px-3 pb-4">
              <SidebarNav nav={nav} pathname={pathname} collapsed={false} closedGroups={closedGroups} onToggleGroup={toggleGroup} isAdmin={isAdmin} offline={offline} />
            </nav>
            <div className="border-t border-slate-100 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{userCard(false)}</div>
          </div>
        </div>
      )}

      <section className="min-w-0 flex-1">
        {maintenanceActive && (
          <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-400 px-5 py-2 text-center text-xs text-amber-950">
            <span className="font-semibold">Modo de manutenção ativo</span>
            <span>· os estudantes estão a ver o ecrã de manutenção; tu entras porque és administrador.</span>
            <a href="/manutencao" target="_blank" rel="noopener" className="font-semibold underline underline-offset-2">
              Ver como estudante
            </a>
            <Link href="/admin/settings" className="font-semibold underline underline-offset-2">
              Desligar
            </Link>
          </div>
        )}
        {preview && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-eletrico px-5 py-2 text-center text-xs font-medium text-white"
          >
            <span className="font-semibold">Modo de pré-visualização</span>
            <span className="text-white/80">· utilizador demo, só em desenvolvimento. As alterações não são guardadas.</span>
          </div>
        )}

        {/* ===== Cabeçalho ===== */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-lg">
          <div className="flex h-16 items-center justify-between gap-4 px-5 md:h-[72px] md:px-10">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Abrir o menu"
                aria-expanded={drawerOpen}
                className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-nevoa md:hidden"
              >
                <Icon name="menu" size={20} />
              </button>
              <Logo href="/dashboard" size="sm" className="md:hidden" />
              <div className="hidden md:block">
                <p className="font-display text-lg font-semibold leading-tight">{current?.label ?? "Dashboard"}</p>
                <p className="text-xs first-letter:uppercase text-slate-400">{todayLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <NotificationBell preview={preview} />
              {!onAi && !hiddenHrefs.includes("/dashboard/ai") && !offline["/dashboard/ai"] && (
                <Link
                  href="/dashboard/ai"
                  className="hidden h-10 items-center gap-2 rounded-xl bg-noite px-4 text-sm font-semibold text-white transition hover:bg-noite-800 sm:inline-flex"
                >
                  <Icon name="sparkles" size={16} className="text-eletrico-claro" />
                  Perguntar à AULORA AI
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* Cada página entra com um fade suave ao navegar. Em baixo, espaço para a barra do telemóvel. */}
        <div
          key={pathname}
          className="animate-fade-up mx-auto max-w-7xl space-y-8 p-5 pb-[calc(6rem+env(safe-area-inset-bottom))] md:p-10"
        >
          {announcements.length > 0 && <AnnouncementBanner items={announcements} />}
          {children}
        </div>
      </section>

      {/* ===== Barra de baixo (telemóvel): atalhos + "Menu" com tudo ===== */}
      <nav
        aria-label="Atalhos (móvel)"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${mobileNav.length + 1}, minmax(0, 1fr))` }}>
          {mobileNav.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                    active ? "text-eletrico" : "text-slate-400 hover:text-noite"
                  }`}
                >
                  <span className={`relative flex h-7 w-12 items-center justify-center rounded-full transition ${active ? "bg-aurora-50" : ""}`}>
                    <Icon name={item.icon} size={19} />
                    {offline[item.href] && <span aria-hidden className="absolute right-2 top-0.5 h-2 w-2 rounded-full bg-amber-400" />}
                  </span>
                  {item.short}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir o menu com todos os módulos"
              className={`flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                current && !current.mobile ? "text-eletrico" : "text-slate-400 hover:text-noite"
              }`}
            >
              <span className={`flex h-7 w-12 items-center justify-center rounded-full transition ${current && !current.mobile ? "bg-aurora-50" : ""}`}>
                <Icon name="menu" size={19} />
              </span>
              Menu
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
