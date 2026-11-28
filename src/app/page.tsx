import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { BrandMark, Logo, SYMBOL_PATHS } from "@/components/ui/Logo";

const NAV_LINKS = [
  { href: "#plataforma", label: "Plataforma" },
  { href: "#funcionalidades", label: "Funcionalidades" },
  { href: "#ai", label: "AULORA AI" },
  { href: "#faq", label: "Perguntas" },
];

const STEPS = [
  {
    title: "Cria a tua conta",
    description: "Regista-te com o teu email em menos de um minuto. Sem cartão, sem complicações.",
  },
  {
    title: "Confirma o email",
    description: "Recebes um código de 6 dígitos que protege o acesso à tua conta.",
  },
  {
    title: "Organiza o semestre",
    description: "Junta disciplinas, prazos e notas no teu workspace e começa a planear.",
  },
];

const FAQ = [
  {
    q: "A AULORA é gratuita?",
    a: "Sim. Criar conta e começar a usar a plataforma é gratuito.",
  },
  {
    q: "Para quem é a AULORA?",
    a: "Para estudantes universitários que querem organizar aulas, tarefas, prazos e notas num só lugar, em vez de espalhados por cadernos, apps e mensagens.",
  },
  {
    q: "Os meus dados estão seguros?",
    a: "A tua conta é protegida por email confirmado e palavra-passe, e os teus dados académicos só são visíveis para ti.",
  },
  {
    q: "Quando ficam disponíveis todos os módulos?",
    a: "Os módulos estão a ser lançados de forma gradual durante o acesso antecipado. Ao criares conta agora, és dos primeiros a usá-los.",
  },
  {
    q: "Funciona no telemóvel?",
    a: "Sim. A AULORA funciona no browser do computador, do tablet e do telemóvel.",
  },
];

/* ---------- Peças reutilizáveis ---------- */

function SectionHeading({
  eyebrow,
  title,
  description,
  tone = "light",
  align = "center",
}: {
  eyebrow: string;
  title: ReactNode;
  description?: string;
  tone?: "light" | "dark";
  align?: "center" | "left";
}) {
  const dark = tone === "dark";
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-xl"}>
      <p
        className={`text-xs font-semibold uppercase tracking-[0.16em] ${dark ? "text-eletrico-claro" : "text-eletrico"}`}
      >
        {eyebrow}
      </p>
      <h2
        className={`mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl ${dark ? "text-white" : "text-noite"}`}
      >
        {title}
      </h2>
      {description && (
        <p
          className={`mt-4 text-base leading-7 text-pretty ${dark ? "text-slate-300" : "text-slate-600"}`}
        >
          {description}
        </p>
      )}
    </div>
  );
}

function FeatureIcon({ name, dark = false }: { name: IconName; dark?: boolean }) {
  return (
    <span
      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
        dark ? "bg-white/10 text-eletrico-claro" : "bg-aurora-50 text-eletrico"
      }`}
    >
      <Icon name={name} size={20} />
    </span>
  );
}

/* ---------- Pré-visualização do produto (ilustrativa) ---------- */

function ProductPreview() {
  const nav: { icon: IconName; label: string }[] = [
    { icon: "dashboard", label: "Visão geral" },
    { icon: "calendar", label: "Planner" },
    { icon: "tasks", label: "Tarefas" },
    { icon: "chart", label: "Notas" },
    { icon: "sparkles", label: "AULORA AI" },
  ];

  const deadlines = [
    { title: "Relatório de Física", tag: "Amanhã", tagClass: "bg-aurora-50 text-eletrico", done: false },
    { title: "Exercícios de Cálculo II", tag: "Qui", tagClass: "bg-slate-100 text-slate-600", done: false },
    { title: "Leitura — Economia", tag: "Feito", tagClass: "bg-slate-100 text-slate-500", done: true },
  ];

  const bars = [55, 70, 62, 80, 74, 88];

  return (
    <div
      aria-hidden
      className="overflow-hidden rounded-2xl bg-white shadow-2xl shadow-tinta/40 ring-1 ring-white/10"
    >
      <div className="flex items-center gap-3 border-b border-slate-200 bg-nevoa px-4 py-3">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        </div>
        <div className="mx-auto w-full max-w-xs rounded-md bg-white px-3 py-1 text-center text-[11px] text-slate-400 ring-1 ring-slate-200">
          aulora.app/dashboard
        </div>
        <div className="w-10" />
      </div>

      <div className="flex text-left">
        <div className="hidden w-48 shrink-0 border-r border-slate-100 p-4 md:block">
          <div className="mb-6 flex items-center gap-2">
            <BrandMark className="h-4 w-auto" />
            <span className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-noite">
              Aulora
            </span>
          </div>
          <div className="space-y-1">
            {nav.map((item, i) => (
              <div
                key={item.label}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium ${
                  i === 0 ? "bg-noite text-white" : "text-slate-500"
                }`}
              >
                <Icon name={item.icon} size={14} />
                {item.label}
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0 flex-1 bg-nevoa p-4 sm:p-5">
          <div className="relative overflow-hidden rounded-xl bg-noite p-4 text-white sm:p-5">
            <p className="text-[11px] font-medium text-eletrico-claro">Terça-feira, 14 de outubro</p>
            <p className="mt-1 font-display text-base font-semibold sm:text-lg">Bom dia, Ana!</p>
            <p className="mt-1 text-xs text-slate-300">Tens 2 prazos esta semana e 3 aulas hoje.</p>
            <svg viewBox="0 0 64 67" className="absolute -bottom-1 right-4 h-20 w-auto">
              <path d={SYMBOL_PATHS.a} fill="#13285A" />
              <path d={SYMBOL_PATHS.sun} fill="#2F6BFF" />
            </svg>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-5">
            <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200 sm:col-span-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-noite">Próximos prazos</p>
                <span className="text-[11px] text-slate-400">Esta semana</span>
              </div>
              <ul className="mt-3 space-y-2.5">
                {deadlines.map((d) => (
                  <li key={d.title} className="flex items-center gap-2.5">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        d.done ? "border-eletrico bg-eletrico text-white" : "border-slate-300"
                      }`}
                    >
                      {d.done && <Icon name="check" size={10} strokeWidth={3} />}
                    </span>
                    <span
                      className={`flex-1 truncate text-xs ${d.done ? "text-slate-400 line-through" : "text-noite"}`}
                    >
                      {d.title}
                    </span>
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${d.tagClass}`}>
                      {d.tag}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200 sm:col-span-2">
              <p className="text-xs font-semibold text-noite">Média do semestre</p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-2xl font-semibold tracking-tight text-noite">15,8</span>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-eletrico">
                  <Icon name="trendingUp" size={12} /> +1,2
                </span>
              </div>
              <div className="mt-3 flex h-14 items-end gap-1.5">
                {bars.map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className={`flex-1 rounded-sm ${i === bars.length - 1 ? "bg-eletrico" : "bg-aurora-100"}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Página ---------- */

export default function Home() {
  return (
    <div className="min-h-screen bg-white text-noite">
      {/* CABEÇALHO (fundo premium Tinta) */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-tinta/85 text-white backdrop-blur-lg">
          <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-6 px-5 md:px-8">
            <Logo tone="dark" />

            <nav aria-label="Principal" className="hidden items-center gap-9 lg:flex">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="text-[15px] text-slate-300 transition hover:text-white"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="hidden rounded-lg px-3 py-2 text-[15px] font-medium text-slate-300 transition hover:text-white sm:block"
              >
                Entrar
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-eletrico px-4 py-2.5 text-[15px] font-semibold text-white transition hover:bg-eletrico-claro"
              >
                Começar
              </Link>

              <details className="group relative lg:hidden">
                <summary
                  aria-label="Abrir menu"
                  className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-lg text-slate-300 ring-1 ring-inset ring-white/15 transition hover:bg-white/5 [&::-webkit-details-marker]:hidden"
                >
                  <Icon name="menu" size={18} />
                </summary>
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-noite p-2 shadow-2xl ring-1 ring-white/10">
                  {NAV_LINKS.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      className="block rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-white/5 hover:text-white"
                    >
                      {link.label}
                    </a>
                  ))}
                  <div className="my-2 h-px bg-white/10" />
                  <Link
                    href="/login"
                    className="block rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-white/5 hover:text-white"
                  >
                    Entrar
                  </Link>
                </div>
              </details>
            </div>
          </div>
        </header>

      {/* HERO PREMIUM (Tinta) */}
      <section className="relative isolate overflow-hidden bg-tinta text-white">
        {/* Símbolo em grande, como no website da identidade */}
        <svg
          aria-hidden
          viewBox="0 0 64 67"
          className="pointer-events-none absolute right-[6%] top-10 -z-10 hidden h-[34rem] w-auto lg:block"
        >
          <path d={SYMBOL_PATHS.a} fill="#0B1B3F" />
          <path d={SYMBOL_PATHS.sun} fill="#2F6BFF" />
        </svg>

        <div className="mx-auto max-w-7xl px-5 pb-24 pt-20 md:px-8 md:pb-32 md:pt-28">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-eletrico-claro">
              Plataforma académica para universitários
            </p>
            <h1 className="mt-6 text-[2.6rem] font-semibold leading-[1.08] tracking-tight text-balance sm:text-6xl">
              Conhecimento com direcção. O teu semestre, organizado.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-pretty text-slate-300">
              Aulas, prazos, tarefas e notas num único workspace — com um assistente inteligente que
              te ajuda a estudar melhor.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="group inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-[15px] font-semibold text-noite transition hover:bg-nevoa"
              >
                Criar conta
                <Icon name="arrowRight" size={16} className="transition group-hover:translate-x-0.5" />
              </Link>
              <a
                href="#plataforma"
                className="inline-flex items-center rounded-xl px-6 py-3.5 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/5"
              >
                Saber mais
              </a>
            </div>

            <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
              {["Gratuito", "Sem cartão", "Dados privados"].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Icon name="check" size={16} className="text-eletrico-claro" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <main>
        {/* PLATAFORMA — pré-visualização a sobrepor o hero */}
        <section id="plataforma" className="scroll-mt-20 bg-nevoa px-5 pb-24 md:px-8 md:pb-32">
          <div className="mx-auto max-w-5xl -translate-y-14 md:-translate-y-20">
            <ProductPreview />
          </div>
          <div className="mx-auto max-w-7xl">
            <SectionHeading
              eyebrow="Plataforma"
              title="Tudo o que importa no teu percurso, num só lugar."
              description="Deixa de saltar entre cadernos, apps e mensagens. A AULORA junta a tua vida académica num workspace pensado para estudantes."
            />
          </div>
        </section>

        {/* FUNCIONALIDADES — grelha bento */}
        <section id="funcionalidades" className="scroll-mt-20 py-24 md:py-32">
          <div className="mx-auto max-w-7xl px-5 md:px-8">
            <SectionHeading
              eyebrow="Funcionalidades"
              title="Ferramentas pensadas em conjunto."
              description="Cada módulo alimenta o outro: os prazos do planner aparecem nas tarefas, as notas mostram onde precisas de estudar mais."
            />

            <div className="mt-16 grid gap-4 md:grid-cols-6">
              <article className="flex flex-col rounded-2xl bg-nevoa p-6 md:col-span-4 md:p-8">
                <FeatureIcon name="calendar" />
                <h3 className="mt-5 text-lg font-semibold">Planner académico</h3>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
                  Horário de aulas, exames e entregas num calendário claro, com a semana sempre à
                  vista.
                </p>
                <div aria-hidden className="mt-8 grid grid-cols-5 gap-2 text-[11px]">
                  {["Seg", "Ter", "Qua", "Qui", "Sex"].map((day, i) => (
                    <div key={day} className="min-w-0 space-y-2">
                      <p className="font-medium text-slate-400">{day}</p>
                      {i !== 2 && (
                        <div className="truncate rounded-lg bg-white px-2 py-2 font-medium text-noite ring-1 ring-inset ring-slate-200">
                          {["Cálculo", "Física", "", "Programação", "Economia"][i]}
                        </div>
                      )}
                      {i === 1 && (
                        <div className="truncate rounded-lg bg-aurora-50 px-2 py-2 font-medium text-eletrico ring-1 ring-inset ring-aurora-100">
                          Entrega
                        </div>
                      )}
                      {i === 3 && (
                        <div className="truncate rounded-lg bg-noite px-2 py-2 font-medium text-white">
                          Exame
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </article>

              <article className="flex flex-col rounded-2xl bg-nevoa p-6 md:col-span-2 md:p-8">
                <FeatureIcon name="chart" />
                <h3 className="mt-5 text-lg font-semibold">Notas e médias</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Regista avaliações e acompanha a média por disciplina.
                </p>
                <div aria-hidden className="mt-auto space-y-3 pt-8">
                  {[
                    { s: "Cálculo II", v: 16, w: "80%" },
                    { s: "Física", v: 14, w: "70%" },
                    { s: "Programação", v: 18, w: "90%" },
                  ].map((row) => (
                    <div key={row.s}>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">{row.s}</span>
                        <span className="font-semibold">{row.v}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-white">
                        <div className="h-1.5 rounded-full bg-eletrico" style={{ width: row.w }} />
                      </div>
                    </div>
                  ))}
                </div>
              </article>

              <article className="flex flex-col rounded-2xl bg-nevoa p-6 md:col-span-2 md:p-8">
                <FeatureIcon name="tasks" />
                <h3 className="mt-5 text-lg font-semibold">Tarefas com prazos</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Trabalhos por disciplina, prioridade e data de entrega.
                </p>
                <ul aria-hidden className="mt-auto space-y-2 pt-8">
                  {[
                    { t: "Resumo cap. 4", done: true },
                    { t: "Laboratório 3", done: false },
                    { t: "Apresentação de grupo", done: false },
                  ].map((task) => (
                    <li
                      key={task.t}
                      className="flex items-center gap-2.5 rounded-lg bg-white px-3 py-2 text-xs"
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          task.done ? "border-eletrico bg-eletrico text-white" : "border-slate-300"
                        }`}
                      >
                        {task.done && <Icon name="check" size={10} strokeWidth={3} />}
                      </span>
                      <span className={task.done ? "text-slate-400 line-through" : ""}>{task.t}</span>
                    </li>
                  ))}
                </ul>
              </article>

              <article className="relative flex flex-col overflow-hidden rounded-2xl bg-noite p-6 text-white md:col-span-4 md:p-8">
                <FeatureIcon name="sparkles" dark />
                <h3 className="mt-5 text-lg font-semibold">AULORA AI</h3>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-300">
                  Um assistente que conhece o teu contexto académico: explica matérias, resume
                  conteúdos e cria planos de estudo.
                </p>
                <div aria-hidden className="mt-8 space-y-3 text-sm">
                  <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-eletrico px-4 py-2.5">
                    Tenho exame de Física na quinta. Por onde começo?
                  </div>
                  <div className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-white/10 px-4 py-2.5 text-slate-200">
                    Vamos dividir em 3 sessões: cinemática hoje, dinâmica amanhã e exercícios na
                    quarta. Queres que adicione ao teu planner?
                  </div>
                </div>
              </article>

              <article className="flex gap-5 rounded-2xl bg-nevoa p-6 md:col-span-3 md:p-8">
                <span className="shrink-0">
                  <FeatureIcon name="shield" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold">Privado por defeito</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    Conta protegida com verificação de email. Os teus dados académicos são só teus.
                  </p>
                </div>
              </article>

              <article className="flex gap-5 rounded-2xl bg-nevoa p-6 md:col-span-3 md:p-8">
                <span className="shrink-0">
                  <FeatureIcon name="clock" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold">Sempre contigo</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    Funciona no computador, tablet e telemóvel. Abre o browser e continua onde
                    paraste.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* COMO FUNCIONA */}
        <section id="como-funciona" className="scroll-mt-20 border-y border-slate-200 bg-nevoa py-24 md:py-32">
          <div className="mx-auto max-w-7xl px-5 md:px-8">
            <SectionHeading eyebrow="Como funciona" title="Começa em menos de dois minutos." />

            <div className="relative mt-16">
              <div
                aria-hidden
                className="absolute left-0 right-0 top-5 hidden h-px bg-gradient-to-r from-transparent via-slate-300 to-transparent md:block"
              />
              <ol className="relative grid gap-10 md:grid-cols-3 md:gap-8">
                {STEPS.map((step, i) => (
                  <li key={step.title} className="relative text-center">
                    <span className="relative mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-noite font-display text-sm font-semibold text-white">
                      {i + 1}
                    </span>
                    <h3 className="mt-6 text-base font-semibold">{step.title}</h3>
                    <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-600">
                      {step.description}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* AULORA AI */}
        <section id="ai" className="scroll-mt-20 py-24 md:py-32">
          <div className="mx-auto max-w-7xl px-5 md:px-8">
            <div className="relative isolate overflow-hidden rounded-3xl bg-noite px-6 py-16 md:px-14 md:py-20">
              <svg
                aria-hidden
                viewBox="0 0 64 67"
                className="pointer-events-none absolute -bottom-1 -right-10 -z-10 h-80 w-auto"
              >
                <path d={SYMBOL_PATHS.a} fill="#13285A" />
                <path d={SYMBOL_PATHS.sun} fill="#2F6BFF" opacity="0.35" />
              </svg>
              <div className="grid items-center gap-12 lg:grid-cols-2">
                <div>
                  <SectionHeading
                    tone="dark"
                    align="left"
                    eyebrow="AULORA AI"
                    title="Um colega de estudo que nunca dorme."
                    description="Mais do que um chatbot: uma camada inteligente que entende as tuas disciplinas, prazos e notas, e te ajuda a decidir o que estudar a seguir."
                  />
                  <Link
                    href="/register"
                    className="group mt-8 inline-flex items-center gap-2 rounded-xl bg-eletrico px-6 py-3.5 text-[15px] font-semibold text-white transition hover:bg-eletrico-claro"
                  >
                    Experimentar a AULORA
                    <Icon name="arrowRight" size={16} className="transition group-hover:translate-x-0.5" />
                  </Link>
                </div>

                <dl className="grid gap-4 sm:grid-cols-2">
                  {[
                    { icon: "book" as const, t: "Explica matérias", d: "Conceitos difíceis em linguagem simples." },
                    { icon: "tasks" as const, t: "Resume conteúdos", d: "Apontamentos e textos em pontos-chave." },
                    { icon: "calendar" as const, t: "Planeia o estudo", d: "Sessões distribuídas até ao exame." },
                    { icon: "trendingUp" as const, t: "Recomenda melhorias", d: "Com base no teu desempenho." },
                  ].map((item) => (
                    <div key={item.t} className="rounded-2xl bg-white/5 p-5 ring-1 ring-inset ring-white/10">
                      <dt className="flex items-center gap-2.5 text-sm font-semibold text-white">
                        <Icon name={item.icon} size={18} className="text-eletrico-claro" />
                        {item.t}
                      </dt>
                      <dd className="mt-2 text-sm leading-6 text-slate-400">{item.d}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-20 pb-24 md:pb-32">
          <div className="mx-auto max-w-3xl px-5 md:px-8">
            <SectionHeading eyebrow="Perguntas frequentes" title="Tens dúvidas? Nós respondemos." />

            <div className="mt-12 divide-y divide-slate-200 border-y border-slate-200">
              {FAQ.map((item) => (
                <details key={item.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left text-base font-medium [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <Icon
                      name="chevronDown"
                      size={18}
                      className="shrink-0 text-slate-400 transition group-open:rotate-180"
                    />
                  </summary>
                  <p className="mt-3 pr-10 text-sm leading-6 text-slate-600">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA — Branco sobre Azul Eléctrico (campanhas) */}
        <section className="px-5 pb-24 md:px-8 md:pb-32">
          <div className="relative isolate mx-auto max-w-7xl overflow-hidden rounded-3xl bg-eletrico px-6 py-16 md:px-14 md:py-20">
            <svg
              aria-hidden
              viewBox="0 0 64 67"
              className="pointer-events-none absolute -bottom-1 right-6 -z-10 hidden h-64 w-auto md:block"
            >
              <path d={SYMBOL_PATHS.a} fill="#FFFFFF" opacity="0.12" />
              <path d={SYMBOL_PATHS.sun} fill="#FFFFFF" opacity="0.12" />
            </svg>
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight text-balance text-white sm:text-4xl">
                O teu próximo semestre pode ser o mais organizado de sempre.
              </h2>
              <p className="mt-4 max-w-xl text-base leading-7 text-white/80">
                Cria a tua conta gratuita e começa hoje.
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <Link
                  href="/register"
                  className="group inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-[15px] font-semibold text-noite transition hover:bg-nevoa"
                >
                  Criar conta gratuita
                  <Icon name="arrowRight" size={16} className="transition group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center rounded-xl px-6 py-3.5 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/40 transition hover:bg-white/10"
                >
                  Já tenho conta
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* RODAPÉ */}
      <footer className="bg-tinta text-slate-400">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:grid-cols-4 md:px-8">
          <div className="md:col-span-2">
            <Logo tone="dark" />
            <p className="mt-5 max-w-xs text-sm leading-6">
              A plataforma de produtividade e gestão académica para estudantes universitários.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Produto</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li><a href="#funcionalidades" className="hover:text-white">Funcionalidades</a></li>
              <li><a href="#ai" className="hover:text-white">AULORA AI</a></li>
              <li><a href="#faq" className="hover:text-white">Perguntas frequentes</a></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Conta</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li><Link href="/register" className="hover:text-white">Criar conta</Link></li>
              <li><Link href="/login" className="hover:text-white">Entrar</Link></li>
              <li><Link href="/forgot-password" className="hover:text-white">Recuperar acesso</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 px-5 py-6 text-xs sm:flex-row md:px-8">
            <p>© 2026 AULORA. Todos os direitos reservados.</p>
            <p>Conhecimento com direcção.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
