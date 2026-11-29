import type { IconName } from "@/components/ui/Icon";

export type NavItem = {
  href: string;
  label: string;
  /** Nome curto para a barra de separadores do telemóvel. */
  short: string;
  icon: IconName;
  group: "Workspace" | "Assistente" | "Conta";
  /** Aparece na barra de separadores do telemóvel. */
  mobile: boolean;
};

export const DASHBOARD_NAV: NavItem[] = [
  { href: "/dashboard", label: "Visão geral", short: "Início", icon: "dashboard", group: "Workspace", mobile: true },
  { href: "/dashboard/planner", label: "Planner", short: "Planner", icon: "calendar", group: "Workspace", mobile: true },
  { href: "/dashboard/tasks", label: "Tarefas", short: "Tarefas", icon: "tasks", group: "Workspace", mobile: true },
  { href: "/dashboard/subjects", label: "Disciplinas", short: "Disciplinas", icon: "book", group: "Workspace", mobile: false },
  { href: "/dashboard/review", label: "Revisão", short: "Revisão", icon: "cards", group: "Workspace", mobile: false },
  { href: "/dashboard/mochila", label: "Mochila", short: "Mochila", icon: "folder", group: "Workspace", mobile: false },
  { href: "/dashboard/kamba", label: "Kamba", short: "Kamba", icon: "camera", group: "Assistente", mobile: true },
  { href: "/dashboard/ai", label: "AULORA AI", short: "AI", icon: "sparkles", group: "Assistente", mobile: true },
  { href: "/dashboard/notifications", label: "Notificações", short: "Avisos", icon: "bell", group: "Conta", mobile: false },
  { href: "/dashboard/profile", label: "Perfil", short: "Perfil", icon: "user", group: "Conta", mobile: false },
  { href: "/dashboard/support", label: "Ajuda e suporte", short: "Ajuda", icon: "message", group: "Conta", mobile: false },
];

export const NAV_GROUPS = ["Workspace", "Assistente", "Conta"] as const;

export function isActive(pathname: string, href: string) {
  return href === "/dashboard"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}
