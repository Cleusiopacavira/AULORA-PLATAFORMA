import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/supabase/user";
import { getLabProgress, getLabProjects, STATUS_LABEL, TECH_LABEL } from "@/lib/lab/queries";
import { ALL_PATH_ITEMS } from "@/lib/lab/paths";

export const metadata: Metadata = { title: "AULORA Lab" };

type Part = { href?: string; icon: IconName; title: string; text: string; state: "ok" | "partial" | "pending"; stateText?: string };

const PARTS: Part[] = [
  {
    href: "/dashboard/lab/programming",
    icon: "code",
    title: "Programming Lab",
    text: "Editor com cores e números de linha. HTML, CSS e JavaScript correm isolados no teu browser, com testes automáticos e a AI a explicar os erros.",
    state: "partial",
    stateText: "Python: só edição",
  },
  { href: "/dashboard/lab/logic", icon: "cpu", title: "Logic Lab", text: "Portas AND, OR, NOT, NAND, NOR, XOR e XNOR, circuitos até 4 entradas, tabelas de verdade e desafios.", state: "ok" },
  { href: "/dashboard/lab/algorithms", icon: "trendingUp", title: "Algorithms Lab", text: "Pesquisas e ordenações passo a passo, com comparações e trocas contadas; pilha, fila e lista ligada.", state: "ok" },
  { href: "/dashboard/lab/paths", icon: "route", title: "Percursos", text: "Iniciante, intermédio e avançado, com o teu progresso guardado.", state: "ok" },
  { href: "/dashboard/lab/projects", icon: "folder", title: "Projetos", text: "Guarda os teus projetos por tecnologia e disciplina, com o estado de cada um.", state: "ok" },
  {
    icon: "database",
    title: "SQL Lab",
    text: "Base de dados de treino só tua, isolada dos dados reais, com exercícios corrigidos automaticamente.",
    state: "pending",
    stateText: "Em preparação",
  },
];

export default async function LabPage() {
  const user = await getCurrentUser();
  const [progress, projects] = user.preview
    ? [{ items: new Set<string>(), available: true }, { projects: [], available: true }]
    : await Promise.all([getLabProgress(), getLabProjects()]);
  const doneCount = ALL_PATH_ITEMS.filter((i) => progress.items.has(i)).length;
  const recent = projects.projects.slice(0, 3);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-noite px-6 py-8 text-white md:px-10">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-eletrico-claro">
          <Icon name="flask" size={22} />
        </span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-eletrico-claro">AULORA Lab</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">O teu laboratório de tecnologia</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
          Aprende a experimentar: escreves código, vês o resultado, os testes corrigem e a AULORA AI explica os erros sem te dar logo a solução.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/dashboard/lab/programming" className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white hover:bg-eletrico/90">
            <Icon name="play" size={14} /> Abrir o editor
          </Link>
          <Link href="/dashboard/lab/paths" className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/15">
            Percursos · {doneCount}/{ALL_PATH_ITEMS.length}
          </Link>
        </div>
      </section>

      {!user.preview && !progress.available && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" /> Podes praticar, mas o progresso e os projetos ainda não são guardados: falta preparar o Lab na base de dados (SQL 16).
        </p>
      )}

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PARTS.map((p) => {
          const chip =
            p.state === "ok" ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Disponível</span>
            ) : p.state === "partial" ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Disponível · {p.stateText}</span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">{p.stateText}</span>
            );
          const body = (
            <>
              <div className="flex items-start justify-between gap-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${p.href ? "bg-nevoa text-noite" : "bg-slate-50 text-slate-400"}`}>
                  <Icon name={p.icon} size={18} />
                </span>
                {chip}
              </div>
              <h2 className={`mt-4 text-sm font-semibold ${p.href ? "group-hover:text-eletrico" : "text-slate-500"}`}>{p.title}</h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">{p.text}</p>
            </>
          );
          return (
            <li key={p.title}>
              {p.href ? (
                <Link href={p.href} className="group block h-full rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 transition hover:ring-eletrico/40">
                  {body}
                </Link>
              ) : (
                <div className="h-full rounded-2xl bg-white p-5 ring-1 ring-slate-200/60" aria-disabled>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Projetos recentes</h2>
          <Link href="/dashboard/lab/projects" className="text-sm font-medium text-eletrico hover:underline">
            Ver todos
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Ainda não guardaste projetos. No editor, carrega em «Guardar como projeto».</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {recent.map((p) => (
              <li key={p.id}>
                <Link
                  href={["web", "javascript", "python"].includes(p.tech) ? `/dashboard/lab/programming?p=${p.id}` : "/dashboard/lab/projects"}
                  className="group flex items-center justify-between gap-4 py-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium group-hover:text-eletrico">{p.title}</span>
                    <span className="block text-xs text-slate-500">
                      {TECH_LABEL[p.tech]} · {STATUS_LABEL[p.status]}
                    </span>
                  </span>
                  <Icon name="arrowRight" size={15} className="shrink-0 text-slate-300 group-hover:text-eletrico" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs leading-5 text-slate-400">
        Segurança: o teu código corre só no teu browser, numa área isolada sem acesso à tua conta, e nunca no servidor da AULORA.
      </p>
    </div>
  );
}
