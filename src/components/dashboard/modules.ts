import type { IconName } from "@/components/ui/Icon";

export type AppModule = {
  name: string;
  href: string;
  description: string;
  icon: IconName;
  /** Classes do quadrado do ícone (fundo + cor do traço). */
  color: string;
};

/** Módulos da plataforma. Usado no dashboard e na landing page. */
export const APP_MODULES: AppModule[] = [
  {
    name: "Planner",
    href: "/dashboard/planner",
    description: "Organiza o teu calendário académico.",
    icon: "calendar",
    color: "bg-aurora-50 text-eletrico",
  },
  {
    name: "Tarefas",
    href: "/dashboard/tasks",
    description: "Acompanha tudo o que precisas fazer.",
    icon: "tasks",
    color: "bg-aurora-50 text-eletrico",
  },
  {
    name: "Disciplinas",
    href: "/dashboard/subjects",
    description: "As tuas disciplinas e as datas de testes e exames.",
    icon: "book",
    color: "bg-aurora-50 text-eletrico",
  },
  {
    name: "AULORA AI",
    href: "/dashboard/ai",
    description: "O teu assistente académico inteligente.",
    icon: "sparkles",
    color: "bg-aurora-50 text-eletrico",
  },
];
