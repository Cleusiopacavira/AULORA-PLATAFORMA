import type { IconName } from "@/components/ui/Icon";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
};

export const DASHBOARD_NAV: NavItem[] = [
  { href: "/dashboard", label: "Visão geral", icon: "dashboard" },
  { href: "/dashboard/planner", label: "Planner", icon: "calendar" },
  { href: "/dashboard/tasks", label: "Tarefas", icon: "tasks" },
  { href: "/dashboard/grades", label: "Notas", icon: "chart" },
  { href: "/dashboard/ai", label: "AULORA AI", icon: "sparkles" },
  { href: "/dashboard/profile", label: "Perfil", icon: "user" },
];

export function isActive(pathname: string, href: string) {
  return href === "/dashboard"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}
