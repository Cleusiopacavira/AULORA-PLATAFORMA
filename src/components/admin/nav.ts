import type { IconName } from "@/components/ui/Icon";
import type { AdminArea } from "@/lib/admin/types";

/* Navegação do AULORA Control Center: 11 áreas em 4 categorias, cada uma com a área exigida. */

export type AdminNavItem = {
  href: string;
  label: string;
  icon: IconName;
  /** Área necessária ("super" = só super admin). */
  area: AdminArea | "super";
  description: string;
};

export const ADMIN_NAV_GROUPS: { label: string; items: AdminNavItem[] }[] = [
  {
    label: "Gestão",
    items: [
      { href: "/admin", label: "Visão geral", icon: "dashboard", area: "analytics", description: "O estado da plataforma num relance: utilizadores, atividade, AI e serviços." },
      { href: "/admin/users", label: "Utilizadores", icon: "users", area: "users", description: "Contas, estado, atividade e ações administrativas." },
      { href: "/admin/retention", label: "Retenção", icon: "trendingUp", area: "analytics", description: "Utilizadores ativos, coortes e uso dos módulos ao longo do tempo." },
    ],
  },
  {
    label: "Plataforma",
    items: [
      { href: "/admin/modules", label: "Módulos", icon: "layers", area: "modules", description: "Estado, utilização e erros dos 13 módulos dos estudantes." },
      { href: "/admin/ai", label: "Saúde da AI", icon: "activity", area: "ai", description: "Pedidos, falhas, latência e fornecedores do motor AULORA AI." },
      { href: "/admin/announcements", label: "Anúncios", icon: "megaphone", area: "announcements", description: "Avisos no painel dos estudantes e notificações." },
    ],
  },
  {
    label: "Operações",
    items: [
      { href: "/admin/support", label: "Suporte", icon: "lifebuoy", area: "support", description: "Pedidos dos estudantes: triagem, respostas e histórico." },
      { href: "/admin/audit", label: "Auditoria", icon: "history", area: "audit", description: "Registo imutável das ações administrativas." },
    ],
  },
  {
    label: "Segurança e sistema",
    items: [
      { href: "/admin/security", label: "Segurança", icon: "shield", area: "security", description: "Equipa, papéis, permissões, 2FA e sessões." },
      { href: "/admin/config", label: "Configuração", icon: "sliders", area: "super", description: "Configuração técnica: modelos de AI, limites e listas." },
      { href: "/admin/settings", label: "Definições", icon: "settings", area: "super", description: "Manutenção, registos, limites da AI e módulos ligados." },
    ],
  },
];

export const ADMIN_NAV: AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

export const isAdminActive = (pathname: string, href: string) =>
  href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

export function allowed(item: { area: AdminArea | "super" }, role: string, areas: AdminArea[]) {
  return item.area === "super" ? role === "super_admin" : areas.includes(item.area);
}

/** Primeira página a que tem acesso (o suporte começa em Suporte, por exemplo). */
export function homeFor(role: string, areas: AdminArea[]): string {
  return ADMIN_NAV.find((i) => allowed(i, role, areas))?.href ?? "/dashboard";
}
