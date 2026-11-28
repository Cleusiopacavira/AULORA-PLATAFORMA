"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon } from "@/components/ui/Icon";
import { BrandMark, Logo } from "@/components/ui/Logo";
import { DASHBOARD_NAV, isActive } from "./nav";

type DashboardShellProps = {
  displayName: string;
  email: string;
  /** Modo de pré-visualização sem conta (só em desenvolvimento). */
  preview?: boolean;
  children: ReactNode;
};

export function DashboardShell({ displayName, email, preview = false, children }: DashboardShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [loggingOut, setLoggingOut] = useState(false);
  const mobileNavRef = useRef<HTMLElement>(null);

  // Navegação móvel: centra a página ativa (só na horizontal, sem mexer no scroll da página).
  useEffect(() => {
    const nav = mobileNavRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active) return;
    nav.scrollTo({ left: active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2, behavior: "smooth" });
  }, [pathname]);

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

  return (
    <div className="flex min-h-screen bg-nevoa text-noite">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white p-6 md:flex">
        <Logo href="/dashboard" className="mb-12" />

        <p className="mb-4 text-xs font-bold uppercase tracking-widest text-slate-400">
          Workspace
        </p>

        <nav className="space-y-2" aria-label="Navegação principal">
          {DASHBOARD_NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold transition ${
                  active
                    ? "bg-noite text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-noite"
                }`}
              >
                <Icon name={item.icon} size={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="relative mt-auto shrink-0 overflow-hidden rounded-2xl bg-noite p-5 text-white">
          <BrandMark tone="dark" className="mb-4 h-6 w-auto" />
          <p className="font-display font-semibold">Estuda com inteligência.</p>
          <p className="mt-2 text-xs leading-5 text-slate-300">
            A AULORA ajuda-te a manter o foco nos teus objetivos.
          </p>
        </div>
      </aside>

      <section className="min-w-0 flex-1">
        {preview && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-eletrico px-5 py-2 text-center text-xs font-medium text-white"
          >
            <span className="font-semibold">Modo de pré-visualização</span>
            <span className="text-white/80">
              · utilizador demo, só em desenvolvimento. As alterações não são guardadas.
            </span>
          </div>
        )}
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 md:px-10 md:py-5">
          <div className="min-w-0">
            <Logo href="/dashboard" className="md:hidden" />
            <p className="hidden text-sm text-slate-400 md:block">
              {current?.label ?? "Dashboard"}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-48 truncate text-sm font-semibold">{displayName}</p>
              <p className="max-w-48 truncate text-xs text-slate-400">{email}</p>
            </div>

            <div
              aria-hidden
              className="flex h-10 w-10 items-center justify-center rounded-full bg-aurora-50 font-bold text-eletrico"
            >
              {displayName.charAt(0).toUpperCase()}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
            >
              {loggingOut ? "A sair..." : "Sair"}
            </button>
          </div>
        </header>

        <nav
          ref={mobileNavRef}
          aria-label="Navegação principal (móvel)"
          className="relative flex gap-2 overflow-x-auto scroll-px-5 border-b border-slate-200 bg-white px-5 py-3 [scrollbar-width:none] md:hidden"
        >
          {DASHBOARD_NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  active ? "bg-eletrico text-white" : "bg-slate-100 text-slate-500"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Cada página entra com um fade suave ao navegar. */}
        <div key={pathname} className="animate-fade-up mx-auto max-w-7xl space-y-8 p-5 md:p-10">
          {children}
        </div>
      </section>
    </div>
  );
}
