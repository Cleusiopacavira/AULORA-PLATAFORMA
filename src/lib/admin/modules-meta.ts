import type { IconName } from "@/components/ui/Icon";
import type { ModuleKey } from "@/lib/settings";

/*
 * Os 13 módulos dos estudantes, tal como estão na navegação. "toggle" = pode ser desligado nas
 * Definições (mecanismo real: app_settings.modules + ModuleGate + verificação nas rotas).
 * Os essenciais não têm interruptor: desligá-los partiria a plataforma.
 */
export type ModuleMeta = {
  key: string;
  label: string;
  icon: IconName;
  href: string;
  toggle?: ModuleKey;
  /** O que mede a coluna "itens". */
  items: string;
  /** O que conta como "utilizador ativo" do módulo nos últimos 30 dias. */
  activity: string;
  deps: string[];
};

export const MODULES: ModuleMeta[] = [
  { key: "inicio", label: "Início", icon: "dashboard", href: "/dashboard", items: "contas", activity: "com atividade na plataforma", deps: ["Supabase Auth", "Base de dados"] },
  { key: "planner", label: "Planner", icon: "calendar", href: "/dashboard/planner", items: "eventos", activity: "criaram eventos", deps: ["Base de dados", "Notificações"] },
  { key: "tasks", label: "Tarefas", icon: "tasks", href: "/dashboard/tasks", items: "tarefas", activity: "criaram tarefas", deps: ["Base de dados", "Notificações"] },
  { key: "subjects", label: "Disciplinas", icon: "book", href: "/dashboard/subjects", items: "disciplinas", activity: "criaram disciplinas", deps: ["Base de dados"] },
  { key: "review", label: "Revisão", icon: "cards", href: "/dashboard/review", toggle: "review", items: "cartões", activity: "fizeram revisões", deps: ["Base de dados", "Motor AI (geração de cartões)"] },
  { key: "kamba", label: "Kamba", icon: "camera", href: "/dashboard/kamba", toggle: "kamba", items: "explicações", activity: "tiraram fotos", deps: ["Motor AI (visão)", "Base de dados"] },
  { key: "mochila", label: "Mochila", icon: "folder", href: "/dashboard/mochila", toggle: "mochila", items: "ficheiros", activity: "enviaram ficheiros", deps: ["Armazenamento", "Base de dados"] },
  { key: "lab", label: "AULORA Lab", icon: "flask", href: "/dashboard/lab", toggle: "lab", items: "projetos", activity: "concluíram exercícios", deps: ["Browser (sandbox)", "Motor AI", "Base de dados"] },
  { key: "research", label: "AULORA Research", icon: "microscope", href: "/dashboard/research", toggle: "research", items: "trabalhos", activity: "editaram trabalhos", deps: ["Motor AI", "Base de dados", "Mochila"] },
  { key: "ai", label: "AULORA AI", icon: "sparkles", href: "/dashboard/ai", toggle: "ai", items: "pedidos (total)", activity: "usaram o chat ou o plano", deps: ["Motor AI (texto)", "Base de dados"] },
  { key: "notifications", label: "Notificações", icon: "bell", href: "/dashboard/notifications", items: "notificações", activity: "ativaram notificações push (total)", deps: ["Web Push (VAPID)", "Agendamento (pg_cron)"] },
  { key: "profile", label: "Perfil", icon: "user", href: "/dashboard/profile", items: "perfis", activity: "com instituição preenchida (total)", deps: ["Supabase Auth"] },
  { key: "support", label: "Ajuda e suporte", icon: "lifebuoy", href: "/dashboard/support", items: "pedidos", activity: "abriram pedidos", deps: ["Base de dados"] },
];

export const moduleMeta = (key: string) => MODULES.find((m) => m.key === key);
