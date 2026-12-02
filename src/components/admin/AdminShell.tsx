"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { ROLE_LABEL, type AdminRole } from "@/lib/admin/types";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin", label: "Visão geral", icon: "dashboard" },
  { href: "/admin/users", label: "Utilizadores", icon: "user" },
  { href: "/admin/retention", label: "Retenção", icon: "trendingUp" },
  { href: "/admin/modules", label: "Módulos", icon: "cards" },
  { href: "/admin/ai", label: "Saúde da AI", icon: "sparkles" },
  { href: "/admin/support", label: "Suporte", icon: "message" },
  { href: "/admin/announcements", label: "Anúncios", icon: "bell" },
  { href: "/admin/audit", label: "Auditoria", icon: "eye" },
  { href: "/admin/security", label: "Segurança", icon: "shield" },
  { href: "/admin/config", label: "Configuração", icon: "dashboard" },
  { href: "/admin/settings", label: "Definições", icon: "settings" },
];

const isActive = (pathname: string, href: string) =>
  href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

export function AdminShell({
  role,
  preview,
  email,
  displayName,
  openTickets = 0,
  maintenanceActive = false,
  children,
}: {
  /** Modo de manutenção ligado nas Definições. */
  maintenanceActive?: boolean;
  /** Pedidos de suporte por responder (mostra um contador). */
  openTickets?: number;
  role: AdminRole;
  preview: boolean;
  email: string;
  displayName: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const current = NAV.find((n) => isActive(pathname, n.href));

  return (
    <div className="flex min-h-screen bg-nevoa text-noite">
      {/* Barra lateral escura: deixa claro que esta é a área de administração */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-noite text-white md:flex">
        <div className="flex h-[72px] items-center gap-2.5 px-6">
          <Logo href="/admin" tone="dark" />
          <span className="rounded-md bg-eletrico px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">Admin</span>
        </div>
        <nav aria-label="Administração" className="flex-1 space-y-0.5 px-3 py-4">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                {active && <span aria-hidden className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-eletrico-claro" />}
                <Icon name={item.icon} size={18} className={active ? "text-eletrico-claro" : "text-slate-400"} />
                <span className="flex-1">{item.label}</span>
                {item.href === "/admin/support" && openTickets > 0 && (
                  <span className="rounded-full bg-eletrico px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white" aria-label={`${openTickets} pedidos novos`}>
                    {openTickets > 99 ? "99+" : openTickets}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-2 border-t border-white/10 p-3">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white"
          >
            <Icon name="arrowRight" size={16} className="rotate-180" /> Voltar à plataforma
          </Link>
          <div className="rounded-xl bg-white/5 p-3">
            <p className="truncate text-sm font-semibold">{displayName}</p>
            <p className="truncate text-xs text-slate-400">{email}</p>
            <span className="mt-2 inline-block rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-eletrico-claro">
              {ROLE_LABEL[role]}
            </span>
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
          <div role="status" className="bg-amber-400 px-5 py-2 text-center text-xs font-semibold text-amber-950">
            Pré-visualização com dados de exemplo · nada é gravado. Entra com uma conta de admin para ver os dados reais.
          </div>
        )}

        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-lg">
          <div className="flex h-16 items-center justify-between gap-4 px-5 md:h-[72px] md:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <span className="rounded-md bg-noite px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white md:hidden">Admin</span>
              <p className="truncate font-display text-lg font-semibold">{current?.label ?? "Administração"}</p>
            </div>
            <Link href="/dashboard" className="text-sm font-medium text-slate-500 hover:text-noite md:hidden">
              Sair do admin
            </Link>
          </div>
          {/* Navegação no telemóvel */}
          <nav aria-label="Administração (móvel)" className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] md:hidden">
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    active ? "bg-noite text-white" : "text-slate-500"
                  }`}
                >
                  <Icon name={item.icon} size={14} /> {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <div key={pathname} className="animate-fade-up mx-auto max-w-7xl space-y-8 p-5 md:p-10">
          {children}
        </div>
      </section>
    </div>
  );
}
