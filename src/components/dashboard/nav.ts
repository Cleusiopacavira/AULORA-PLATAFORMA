import type { IconName } from "@/components/ui/Icon";

/*
 * Navegação dos estudantes: a ÚNICA definição dos módulos e das categorias.
 * Usada pela barra lateral (computador), pela gaveta e pela barra de baixo (telemóvel).
 * 13 módulos em 6 categorias. O painel de admin tem a sua própria navegação (AdminShell).
 */

export type NavGroupId = "overview" | "organization" | "learning" | "resources" | "ai" | "account";

export const NAV_GROUPS: { id: NavGroupId; label: string }[] = [
  { id: "overview", label: "Visão geral" },
  { id: "organization", label: "Organização académica" },
  { id: "learning", label: "Aprendizagem" },
  { id: "resources", label: "Recursos académicos" },
  { id: "ai", label: "Inteligência artificial" },
  { id: "account", label: "Conta e suporte" },
];

export type NavItem = {
  href: string;
  label: string;
  /** Nome curto para a barra de baixo do telemóvel. */
  short: string;
  icon: IconName;
  group: NavGroupId;
  /** Aparece na barra de baixo do telemóvel (as restantes ficam na gaveta "Menu"). */
  mobile: boolean;
  /** Etiqueta discreta ao lado do nome. */
  badge?: "AI" | "Novo";
};

export const DASHBOARD_NAV: NavItem[] = [
  { href: "/dashboard", label: "Início", short: "Início", icon: "dashboard", group: "overview", mobile: true },

  { href: "/dashboard/planner", label: "Planner", short: "Planner", icon: "calendar", group: "organization", mobile: true },
  { href: "/dashboard/tasks", label: "Tarefas", short: "Tarefas", icon: "tasks", group: "organization", mobile: false },
  { href: "/dashboard/subjects", label: "Disciplinas", short: "Disciplinas", icon: "book", group: "organization", mobile: false },

  { href: "/dashboard/review", label: "Revisão", short: "Revisão", icon: "cards", group: "learning", mobile: false },
  { href: "/dashboard/kamba", label: "Kamba", short: "Kamba", icon: "camera", group: "learning", mobile: true, badge: "Novo" },

  { href: "/dashboard/mochila", label: "Mochila", short: "Mochila", icon: "folder", group: "resources", mobile: false },
  { href: "/dashboard/lab", label: "AULORA Lab", short: "Lab", icon: "flask", group: "resources", mobile: false, badge: "Novo" },
  { href: "/dashboard/research", label: "AULORA Research", short: "Research", icon: "microscope", group: "resources", mobile: false, badge: "Novo" },

  { href: "/dashboard/ai", label: "AULORA AI", short: "AI", icon: "sparkles", group: "ai", mobile: true, badge: "AI" },

  { href: "/dashboard/notifications", label: "Notificações", short: "Avisos", icon: "bell", group: "account", mobile: false },
  { href: "/dashboard/profile", label: "Perfil", short: "Perfil", icon: "user", group: "account", mobile: false },
  { href: "/dashboard/support", label: "Ajuda e suporte", short: "Ajuda", icon: "message", group: "account", mobile: false },
];

export function isActive(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/** Categoria do módulo aberto (para a expandir automaticamente). */
export function activeGroup(pathname: string): NavGroupId | undefined {
  return DASHBOARD_NAV.find((item) => isActive(pathname, item.href))?.group;
}
