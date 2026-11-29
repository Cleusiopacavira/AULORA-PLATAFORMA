"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { DASHBOARD_NAV, NAV_GROUPS, isActive } from "./nav";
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
  /** Entradas do menu escondidas (módulos desligados pelo admin). */
  hiddenHrefs?: string[];
  children: ReactNode;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "A";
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
  children,
}: DashboardShellProps) {
  const nav = DASHBOARD_NAV.filter((item) => !hiddenHrefs.includes(item.href));
  const mobileNav = nav.filter((item) => item.mobile);
  const router = useRouter();
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [loggingOut, setLoggingOut] = useState(false);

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

  const current = DASHBOARD_NAV.find((item) => isActive(pathname, item.href));
  const onAi = current?.href === "/dashboard/ai";
  const avatar = initials(displayName);

  return (
    <div className="flex min-h-screen bg-nevoa text-noite">
      {/* ===== Barra lateral (computador) ===== */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white md:flex">
        <div className="flex h-[72px] items-center px-6">
          <Logo href="/dashboard" />
        </div>

        <nav aria-label="Navegação principal" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group}>
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">{group}</p>
              <ul className="space-y-0.5">
                {nav.filter((item) => item.group === group).map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                          active ? "bg-aurora-50 text-eletrico" : "text-slate-600 hover:bg-nevoa hover:text-noite"
                        }`}
                      >
                        {active && <span aria-hidden className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-eletrico" />}
                        <Icon name={item.icon} size={18} className={active ? "text-eletrico" : "text-slate-400"} />
                        <span className="flex-1">{item.label}</span>
                        {item.href === "/dashboard/ai" && (
                          <span className="rounded-md bg-noite px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white">AI</span>
                        )}
                        {item.href === "/dashboard/kamba" && (
                          <span className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-eletrico ring-1 ring-inset ring-eletrico/30">Novo</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {group === "Conta" && isAdmin && (
                <Link
                  href="/admin"
                  className="mt-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-nevoa hover:text-noite"
                >
                  <Icon name="shield" size={18} className="text-slate-400" />
                  <span className="flex-1">Painel admin</span>
                  <Icon name="arrowRight" size={14} className="text-slate-300" />
                </Link>
              )}
            </div>
          ))}
        </nav>

        {/* Cartão do utilizador */}
        <div className="border-t border-slate-100 p-3">
          <div className="flex items-center gap-3 rounded-xl p-2">
            <Link
              href="/dashboard/profile"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-noite font-display text-sm font-semibold text-white"
              aria-label="Abrir o perfil"
            >
              {avatar}
            </Link>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{displayName}</p>
              <p className="truncate text-xs text-slate-400">{email}</p>
            </div>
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
        </div>
      </aside>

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
            <div className="min-w-0">
              <Logo href="/dashboard" size="sm" className="md:hidden" />
              <div className="hidden md:block">
                <p className="font-display text-lg font-semibold leading-tight">{current?.label ?? "Dashboard"}</p>
                <p className="text-xs first-letter:uppercase text-slate-400">{todayLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <NotificationBell preview={preview} />
              {!onAi && (
                <Link
                  href="/dashboard/ai"
                  className="hidden h-10 items-center gap-2 rounded-xl bg-noite px-4 text-sm font-semibold text-white transition hover:bg-noite-800 sm:inline-flex"
                >
                  <Icon name="sparkles" size={16} className="text-eletrico-claro" />
                  Perguntar à AULORA AI
                </Link>
              )}

              {/* Menu da conta (telemóvel) */}
              <details className="relative md:hidden">
                <summary
                  aria-label="Menu da conta"
                  className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full bg-noite font-display text-sm font-semibold text-white [&::-webkit-details-marker]:hidden"
                >
                  {avatar}
                </summary>
                <div className="animate-scale-in absolute right-0 mt-2 w-60 origin-top-right rounded-2xl bg-white p-2 shadow-xl ring-1 ring-slate-200">
                  <div className="border-b border-slate-100 px-3 pb-3 pt-2">
                    <p className="truncate text-sm font-semibold">{displayName}</p>
                    <p className="truncate text-xs text-slate-400">{email}</p>
                  </div>
                  <div className="mt-1">
                    {nav.filter((item) => !item.mobile).map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-slate-600 hover:bg-nevoa hover:text-noite"
                      >
                        <Icon name={item.icon} size={16} /> {item.label}
                      </Link>
                    ))}
                  </div>
                  {isAdmin && (
                    <Link
                      href="/admin"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-slate-600 hover:bg-nevoa hover:text-noite"
                    >
                      <Icon name="shield" size={16} /> Painel admin
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Icon name="logout" size={16} /> {loggingOut ? "A sair…" : "Terminar sessão"}
                  </button>
                </div>
              </details>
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

      {/* ===== Barra de separadores (telemóvel) ===== */}
      <nav
        aria-label="Navegação principal (móvel)"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${mobileNav.length}, minmax(0, 1fr))` }}>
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
                  <span className={`flex h-7 w-12 items-center justify-center rounded-full transition ${active ? "bg-aurora-50" : ""}`}>
                    <Icon name={item.icon} size={19} />
                  </span>
                  {item.short}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
