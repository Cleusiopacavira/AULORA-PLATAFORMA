import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { BrandMark, Logo, SYMBOL_PATHS } from "@/components/ui/Logo";
import { SITE, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { url: "/" },
};

const NAV_LINKS = [
  { href: "#missao", label: "Missão" },
  { href: "#funcionalidades", label: "Funcionalidades" },
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#faq", label: "Perguntas" },
];

const FACTS = [
  { value: "8", suffix: "", label: "módulos ligados entre si: do Kamba ao Planner, da Revisão à Mochila" },
  { value: "~5", suffix: " s", label: "para o Kamba ler uma foto do quadro e começar a explicar" },
  { value: "24", suffix: "h", label: "a AULORA AI está disponível a qualquer hora" },
  { value: "0", suffix: " Kz", label: "para criar conta e começar a organizar o semestre" },
];

const FEATURES: { icon: IconName; title: string; tag: string; text: string; href: string }[] = [
  { icon: "camera", title: "Kamba", tag: "Novo · Foto ao quadro", text: "Tira foto ao quadro ou ao caderno: explicação passo a passo, resumo, exercícios e as datas dos testes.", href: "/register" },
  { icon: "cards", title: "Revisão", tag: "Novo · Repetição espaçada", text: "Cartões que voltam no momento certo, quiz e revisão que acelera antes de cada teste.", href: "/register" },
  { icon: "sparkles", title: "AULORA AI", tag: "Assistente", text: "Tira dúvidas de qualquer matéria e cria planos que vão direto para o Planner.", href: "/register" },
  { icon: "bell", title: "Lembretes", tag: "Novo · Notificações", text: "Avisos de aulas, testes e prazos no telemóvel, mesmo com a app fechada.", href: "/register" },
  { icon: "calendar", title: "Planner", tag: "Semana à vista", text: "Aulas, exames e sessões de estudo num calendário semanal.", href: "/register" },
  { icon: "tasks", title: "Tarefas", tag: "Prazos e prioridades", text: "Trabalhos por disciplina, com alertas de atraso.", href: "/register" },
  { icon: "book", title: "Disciplinas", tag: "Testes e exames", text: "As tuas disciplinas e as datas de cada teste, sempre à vista.", href: "/register" },
  { icon: "folder", title: "Mochila", tag: "Novo · Materiais", text: "PDFs, slides e fotos do quadro organizados por disciplina.", href: "/register" },
];

const STEPS = [
  { title: "Cria a tua conta", text: "Regista-te com o teu email em menos de um minuto. Sem cartão." },
  { title: "Escolhe as disciplinas", text: "Indica a instituição, o curso e as cadeiras deste semestre." },
  { title: "Tira foto ao quadro", text: "O Kamba explica a matéria e põe as datas dos testes na agenda." },
  { title: "Revê e não esqueças", text: "Cartões no momento certo e lembretes antes de cada teste." },
];

const FAQ = [
  { q: "A AULORA é gratuita?", a: "Sim. Criar conta e começar a usar a plataforma é gratuito." },
  {
    q: "O que é o Kamba?",
    a: "É o teu colega de estudo com IA: tiras foto ao quadro, ao caderno ou a um slide e ele explica a matéria passo a passo, faz um resumo, cria exercícios parecidos com resolução e cartões de revisão, e encontra as datas de testes escritas no quadro. Podes partilhar a explicação com a turma por um link.",
  },
  { q: "As fotos ficam guardadas?", a: "Não. A foto só é usada para criar a explicação; guardamos apenas o texto que o Kamba escreveu." },
  {
    q: "Para quem é a AULORA?",
    a: "Para estudantes universitários que querem organizar aulas, tarefas, prazos e testes num só lugar, em vez de espalhados por cadernos, apps e mensagens.",
  },
  {
    q: "Os meus dados estão seguros?",
    a: "A tua conta é protegida por email confirmado e palavra-passe, e os teus dados académicos só são visíveis para ti.",
  },
  {
    q: "A AULORA AI faz os trabalhos por mim?",
    a: "Não. Explica matérias, ajuda a rever e a planear o estudo, mas foi pensada para te ajudar a aprender, não para entregar trabalhos feitos.",
  },
  { q: "Funciona no telemóvel?", a: "Sim. A AULORA funciona no browser do computador, do tablet e do telemóvel, e podes adicioná-la ao ecrã principal para receber lembretes como numa app." },
];

/* ---------- Peças ---------- */

function Pill({ children, tone = "soft" }: { children: ReactNode; tone?: "soft" | "dark" | "white" }) {
  const styles = {
    soft: "bg-aurora-50 text-eletrico ring-aurora-100",
    dark: "bg-noite text-white ring-noite",
    white: "bg-white text-noite ring-slate-200",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-3.5 py-1 text-xs font-medium ring-1 ring-inset ${styles[tone]}`}>
      {children}
    </span>
  );
}

/** Formas planas (sem gradientes) que substituem as "ondas" da referência. */
function SoftShapes({ color, opacity = 0.14 }: { color: string; opacity?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 300 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
      <ellipse cx="250" cy="190" rx="170" ry="95" fill={color} opacity={opacity} />
      <ellipse cx="300" cy="120" rx="120" ry="70" fill={color} opacity={opacity * 0.8} />
    </svg>
  );
}

function Symbol({ className, a, sun }: { className: string; a: string; sun: string }) {
  return (
    <svg aria-hidden viewBox="0 0 64 67" className={`pointer-events-none ${className}`}>
      <path d={SYMBOL_PATHS.a} fill={a} />
      <path d={SYMBOL_PATHS.sun} fill={sun} />
    </svg>
  );
}

/* ---------- Ilustrações dos passos (no lugar das fotografias) ---------- */

function StepArt({ index }: { index: number }) {
  if (index === 0)
    return (
      <div className="space-y-2 rounded-xl bg-white p-3 shadow-sm">
        <div className="h-2 w-16 rounded bg-slate-200" />
        <div className="h-6 rounded-md ring-1 ring-slate-200" />
        <div className="h-6 rounded-md ring-1 ring-slate-200" />
        <div className="h-6 rounded-md bg-eletrico" />
      </div>
    );
  if (index === 1)
    return (
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-white p-3 shadow-sm text-[9px] font-medium">
        {["Cálculo", "Física", "Prog.", "Economia", "Química", "Inglês"].map((s, i) => (
          <span key={s} className={`truncate rounded-md px-1.5 py-1.5 ${i === 0 ? "bg-noite text-white" : "bg-nevoa text-slate-600"}`}>
            {s}
          </span>
        ))}
      </div>
    );
  if (index === 2)
    return (
      <div className="overflow-hidden rounded-xl bg-white text-[9px] shadow-sm">
        <div className="bg-[#1f3b2c] px-2.5 py-2 font-mono leading-4 text-[#eef0e6]">
          <p>y = sin(x²)</p>
          <p>y&apos; = cos(x²)·2x</p>
          <p className="text-amber-200">TESTE: sexta</p>
        </div>
        <div className="space-y-1.5 p-2.5">
          <p className="font-semibold text-eletrico">Kamba explicou</p>
          <div className="inline-flex items-center gap-1 rounded-md bg-aurora-50 px-1.5 py-1 font-semibold text-eletrico">
            <Icon name="calendar" size={9} /> Teste sexta → agenda
          </div>
        </div>
      </div>
    );
  return (
    <div className="space-y-2 rounded-xl bg-white p-3 text-[10px] shadow-sm">
      <p className="font-semibold text-noite">Derivada de eˣ?</p>
      <div className="grid grid-cols-4 gap-1 text-center text-[8px] font-semibold">
        <span className="rounded bg-red-50 py-1 text-red-700">Errei</span>
        <span className="rounded bg-amber-50 py-1 text-amber-800">Difícil</span>
        <span className="rounded bg-eletrico py-1 text-white">Bem</span>
        <span className="rounded bg-emerald-50 py-1 text-emerald-700">Fácil</span>
      </div>
      <div className="inline-flex items-center gap-1 rounded-md bg-nevoa px-2 py-1 text-slate-600">
        <Icon name="bell" size={10} /> Teste amanhã · 12 cartões
      </div>
    </div>
  );
}

/* ---------- Dados estruturados (Google) ---------- */

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organizacao`,
      name: SITE.name,
      url: SITE_URL,
      logo: `${SITE_URL}/apple-icon`,
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#site`,
      name: SITE.name,
      url: SITE_URL,
      inLanguage: "pt",
      publisher: { "@id": `${SITE_URL}/#organizacao` },
    },
    {
      "@type": "SoftwareApplication",
      name: SITE.name,
      url: SITE_URL,
      description: SITE.description,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web",
      inLanguage: "pt",
      offers: { "@type": "Offer", price: "0", priceCurrency: "AOA" },
      publisher: { "@id": `${SITE_URL}/#organizacao` },
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQ.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    },
  ],
};

/* ---------- Página ---------- */

export default function Home() {
  return (
    <div className="min-h-screen bg-white text-noite">
      <script
        type="application/ld+json"
        // "<" escapado para o JSON nunca fechar a tag <script>.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }}
      />
      {/* NAVBAR — cápsula flutuante */}
      <header className="sticky top-0 z-30 px-4 pt-4 md:px-8">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 rounded-full bg-noite pl-5 pr-2 text-white shadow-lg shadow-noite/20">
          <Logo tone="dark" size="sm" />

          <nav aria-label="Principal" className="hidden items-center gap-7 lg:flex">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="text-sm text-slate-300 transition hover:text-white">
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <Link href="/login" className="hidden rounded-full px-4 py-2 text-sm font-medium text-slate-300 transition hover:text-white sm:block">
              Entrar
            </Link>
            <Link
              href="/register"
              className="group inline-flex h-10 items-center gap-2 rounded-full bg-eletrico pl-4 pr-3 text-sm font-semibold text-white transition hover:bg-eletrico-claro"
            >
              Começar
              <Icon name="arrowRight" size={15} className="transition group-hover:translate-x-0.5" />
            </Link>
            <details className="group relative lg:hidden">
              <summary
                aria-label="Abrir menu"
                className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10 [&::-webkit-details-marker]:hidden"
              >
                <Icon name="menu" size={18} />
              </summary>
              <div className="absolute right-0 mt-3 w-56 rounded-2xl bg-noite p-2 shadow-2xl ring-1 ring-white/10">
                {NAV_LINKS.map((link) => (
                  <a key={link.href} href={link.href} className="block rounded-xl px-3 py-2 text-sm text-slate-300 hover:bg-white/5 hover:text-white">
                    {link.label}
                  </a>
                ))}
                <div className="my-2 h-px bg-white/10" />
                <Link href="/login" className="block rounded-xl px-3 py-2 text-sm text-slate-300 hover:bg-white/5 hover:text-white">
                  Entrar
                </Link>
              </div>
            </details>
          </div>
        </div>
      </header>

      <main>
        {/* HERO */}
        <section className="px-5 pb-20 pt-16 md:px-8 md:pb-28 md:pt-24">
          <div className="mx-auto max-w-5xl text-center">
            <div className="animate-fade-up">
              <Pill>Novo: Kamba — tira foto ao quadro e percebe tudo</Pill>
            </div>
            <h1 className="animate-fade-up [animation-delay:80ms] mx-auto mt-6 max-w-3xl text-[2.5rem] font-medium leading-[1.1] tracking-tight text-balance sm:text-6xl">
              O teu semestre organizado, com direcção.
            </h1>
            <p className="animate-fade-up [animation-delay:160ms] mx-auto mt-5 max-w-xl text-base leading-7 text-pretty text-slate-500 sm:text-lg">
              Percebe a matéria a partir de uma foto do quadro, revê no momento certo e nunca mais te esqueças de um teste — tudo num único workspace com IA.
            </p>
            <div className="animate-fade-up [animation-delay:240ms] mt-8 flex flex-wrap justify-center gap-3">
              <Link
                href="/register"
                className="group inline-flex h-12 items-center gap-2 rounded-full bg-noite pl-6 pr-5 text-[15px] font-semibold text-white transition hover:bg-noite-800"
              >
                Criar conta gratuita
                <Icon name="arrowRight" size={16} className="transition group-hover:translate-x-0.5" />
              </Link>
              <a
                href="#funcionalidades"
                className="inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold text-noite ring-1 ring-inset ring-slate-200 transition hover:bg-nevoa"
              >
                Ver funcionalidades
              </a>
            </div>

            {/* Três cartões, como na referência: claro · cor da marca · escuro */}
            <div className="mt-16 grid gap-4 text-left sm:grid-cols-3">
              <Link href="/register" className="group relative isolate flex min-h-52 flex-col overflow-hidden rounded-[28px] bg-nevoa p-6 transition duration-300 hover:-translate-y-1 animate-scale-in [animation-delay:320ms]">
                <SoftShapes color="#2F6BFF" opacity={0.08} />
                <span className="font-display text-2xl font-medium">Kamba</span>
                <span className="mt-2 max-w-[14rem] text-sm leading-6 text-slate-500">Foto ao quadro → explicação, exercícios e cartões</span>
                <Icon name="camera" size={22} className="mt-auto text-eletrico" />
              </Link>
              <Link href="/register" className="group relative isolate flex min-h-52 flex-col overflow-hidden rounded-[28px] bg-eletrico p-6 text-white transition duration-300 hover:-translate-y-1 animate-scale-in [animation-delay:420ms]">
                <SoftShapes color="#FFFFFF" opacity={0.14} />
                <span className="font-display text-2xl font-medium">Revisão e lembretes</span>
                <span className="mt-2 max-w-[14rem] text-sm leading-6 text-white/80">Cartões no momento certo e avisos antes de cada teste</span>
                <Icon name="cards" size={22} className="mt-auto" />
              </Link>
              <Link href="/register" className="group relative isolate flex min-h-52 flex-col overflow-hidden rounded-[28px] bg-noite p-6 text-white transition duration-300 hover:-translate-y-1 animate-scale-in [animation-delay:520ms]">
                <Symbol className="absolute -bottom-3 -right-4 h-40 w-auto" a="#13285A" sun="#2F6BFF" />
                <span className="relative font-display text-2xl font-medium">AULORA AI</span>
                <span className="relative mt-2 max-w-[14rem] text-sm leading-6 text-slate-300">Tira dúvidas e cria planos de estudo para o Planner</span>
                <Icon name="sparkles" size={22} className="relative mt-auto text-eletrico-claro" />
              </Link>
            </div>
          </div>
        </section>

        {/* MISSÃO — bloco suave com cartões flutuantes */}
        <section id="missao" className="scroll-mt-24 px-5 md:px-8">
          <div className="reveal mx-auto grid max-w-6xl items-center gap-12 rounded-[32px] bg-nevoa px-6 py-14 md:px-14 md:py-16 lg:grid-cols-2">
            <div>
              <Pill tone="dark">Missão</Pill>
              <h2 className="mt-5 text-3xl font-medium tracking-tight sm:text-4xl">A nossa missão é</h2>
              <p className="mt-4 max-w-md text-base leading-7 text-noite">
                Dar a cada estudante uma forma simples de organizar o percurso académico e de saber, todos os dias, o que estudar a seguir.
              </p>
              <p className="mt-3 max-w-md text-sm leading-6 text-slate-500">
                Menos tempo a procurar prazos em mensagens e a decifrar apontamentos. Mais tempo a aprender.
              </p>
            </div>

            <div aria-hidden className="relative mx-auto grid w-full max-w-md grid-cols-[1.15fr_1fr] items-start gap-4">
              {/* Cartão: evolução da média */}
              <div className="animate-float relative mt-10 rounded-3xl bg-white p-5 shadow-xl shadow-noite/5">
                <span className="absolute -top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full bg-noite text-eletrico-claro">
                  <Icon name="trendingUp" size={16} />
                </span>
                <p className="font-display text-base font-medium leading-snug">Preparação em subida</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">Revês no momento certo e chegas ao teste preparado.</p>
                <svg viewBox="0 0 160 60" className="mt-4 w-full">
                  <polyline points="4,46 40,30 80,40 120,18 156,10" fill="none" stroke="#2F6BFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  {[
                    [40, 30],
                    [80, 40],
                    [120, 18],
                  ].map(([x, y]) => (
                    <circle key={x} cx={x} cy={y} r="4" fill="#fff" stroke="#0B1B3F" strokeWidth="2" />
                  ))}
                </svg>
              </div>

              {/* Cartão: símbolo + etiqueta escura */}
              <div className="relative">
                <div className="relative flex aspect-[4/5] items-end justify-center overflow-hidden rounded-3xl bg-eletrico">
                  <Symbol className="h-[78%] w-auto translate-y-1" a="#0B1B3F" sun="#FFFFFF" />
                </div>
                <div className="animate-float [animation-delay:-3s] relative -mt-6 mx-2 flex items-center gap-2.5 rounded-2xl bg-noite p-2.5 pr-3 text-white shadow-lg">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-eletrico">
                    <Icon name="check" size={15} />
                  </span>
                  <span className="text-[11px] leading-4">Semestre organizado e sem prazos esquecidos</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FACTOS */}
        <section className="px-5 py-16 md:px-8 md:py-20">
          <dl className="mx-auto grid max-w-5xl grid-cols-2 gap-4 lg:grid-cols-4">
            {FACTS.map((f) => (
              <div key={f.label} className="reveal rounded-3xl bg-white p-5 transition duration-300 hover:-translate-y-1 shadow-[0_8px_30px_rgba(11,27,63,0.07)] ring-1 ring-slate-100 md:p-6">
                <dt className="sr-only">{f.label}</dt>
                <dd>
                  <span className="font-display text-4xl font-medium tracking-tight">
                    {f.value}
                    <span className="text-xl text-slate-400">{f.suffix}</span>
                  </span>
                  <p className="mt-3 text-xs leading-5 text-slate-500">{f.label}</p>
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* FUNCIONALIDADES — bloco de cor a sair pela direita */}
        <section id="funcionalidades" className="relative scroll-mt-24 overflow-hidden py-12 md:py-16">
          <div aria-hidden className="absolute inset-y-0 left-[38%] right-0 hidden overflow-hidden rounded-l-[40px] bg-eletrico lg:block">
            <SoftShapes color="#FFFFFF" opacity={0.12} />
          </div>
          <div className="reveal relative mx-auto max-w-6xl px-5 md:px-8">
            <div className="max-w-sm">
              <h2 className="text-3xl font-medium tracking-tight sm:text-4xl">Funcionalidades</h2>
              <p className="mt-3 text-sm leading-6 text-slate-500">
                Cada módulo alimenta o outro: os testes que o Kamba encontra vão para a agenda, a Revisão acelera antes deles e os lembretes chegam ao teu telemóvel.
              </p>
            </div>
            <div className="-mx-5 mt-10 flex snap-x snap-mandatory gap-4 relative overflow-x-auto px-5 pb-4 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 lg:grid-cols-4">
              {FEATURES.map((f, i) => (
                <article
                  key={f.title}
                  className={`flex w-[78%] shrink-0 snap-start flex-col rounded-3xl p-5 transition duration-300 hover:-translate-y-1 shadow-[0_8px_30px_rgba(11,27,63,0.08)] md:w-auto ${
                    i >= 2 ? "bg-white lg:bg-white/85 lg:backdrop-blur" : "bg-white"
                  }`}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-aurora-50 text-eletrico">
                    <Icon name={f.icon} size={19} />
                  </span>
                  <h3 className="mt-4 text-base font-semibold">{f.title}</h3>
                  <span className="mt-2 w-fit rounded-full bg-aurora-50 px-2.5 py-0.5 text-[11px] font-medium text-eletrico">{f.tag}</span>
                  <p className="mt-3 text-sm leading-6 text-slate-500">{f.text}</p>
                  <Link
                    href={f.href}
                    className="group mt-6 inline-flex h-9 w-fit items-center gap-3 rounded-full px-4 text-sm font-medium ring-1 ring-inset ring-slate-200 transition hover:bg-nevoa"
                  >
                    Experimentar
                    <Icon name="arrowRight" size={14} className="transition group-hover:translate-x-0.5" />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* COMO FUNCIONA — cartões com ilustração no lugar das fotos */}
        <section id="como-funciona" className="scroll-mt-24 px-5 py-20 md:px-8 md:py-28">
          <div className="mx-auto max-w-6xl">
            <h2 className="text-3xl font-medium tracking-tight sm:text-4xl">Como funciona</h2>
            <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="reveal group">
                  <div aria-hidden className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-nevoa p-6 transition duration-500 group-hover:bg-aurora-50">
                    <div className="w-full max-w-[12rem] transition duration-500 group-hover:-translate-y-1 group-hover:scale-[1.03]">
                      <StepArt index={i} />
                    </div>
                  </div>
                  <p className="mt-4 text-xs font-semibold text-eletrico">Passo {i + 1}</p>
                  <h3 className="mt-1 text-base font-semibold">{s.title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-500">{s.text}</p>
                </li>
              ))}
            </ol>
            <div aria-hidden className="mt-10 h-1 rounded-full bg-nevoa">
              <div className="h-1 w-1/4 rounded-full bg-noite" />
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-24 px-5 pb-20 md:px-8 md:pb-28">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <Pill>Perguntas frequentes</Pill>
              <h2 className="mt-5 text-3xl font-medium tracking-tight sm:text-4xl">Tens dúvidas? Nós respondemos.</h2>
            </div>
            <div className="space-y-3">
              {FAQ.map((item) => (
                <details key={item.q} className="reveal group rounded-2xl transition bg-nevoa px-5 py-4 open:bg-white open:shadow-[0_8px_30px_rgba(11,27,63,0.07)] open:ring-1 open:ring-slate-100">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-noite ring-1 ring-slate-200 transition group-open:rotate-45 group-open:bg-noite group-open:text-white group-open:ring-noite">
                      <Icon name="plus" size={15} />
                    </span>
                  </summary>
                  <p className="mt-3 pr-10 text-sm leading-6 text-slate-500">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="px-5 pb-20 md:px-8 md:pb-28">
          <div className="reveal relative isolate mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-eletrico px-6 py-14 text-center md:py-20">
            <SoftShapes color="#FFFFFF" opacity={0.12} />
            <div className="relative">
              <BrandMark tone="mono-dark" className="mx-auto h-10 w-auto" />
              <h2 className="mx-auto mt-6 max-w-2xl text-3xl font-medium tracking-tight text-balance text-white sm:text-5xl">
                O teu próximo semestre começa aqui.
              </h2>
              <p className="mx-auto mt-4 max-w-md text-base leading-7 text-white/80">Cria a tua conta gratuita e organiza-te hoje.</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link
                  href="/register"
                  className="group inline-flex h-12 items-center gap-2 rounded-full bg-white pl-6 pr-5 text-[15px] font-semibold text-noite transition hover:bg-nevoa"
                >
                  Criar conta gratuita
                  <Icon name="arrowRight" size={16} className="transition group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/40 transition hover:bg-white/10"
                >
                  Já tenho conta
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* RODAPÉ */}
      <footer className="px-4 pb-4 md:px-8 md:pb-8">
        <div className="mx-auto max-w-6xl rounded-[32px] bg-noite text-slate-400">
          <div className="grid gap-10 px-6 py-12 md:grid-cols-4 md:px-12">
            <div className="md:col-span-2">
              <Logo tone="dark" />
              <p className="mt-5 max-w-xs text-sm leading-6">O colega de estudo e a agenda académica dos estudantes universitários em Angola.</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Produto</p>
              <ul className="mt-4 space-y-3 text-sm">
                <li><a href="#funcionalidades" className="hover:text-white">Funcionalidades</a></li>
                <li><a href="#funcionalidades" className="hover:text-white">Kamba</a></li>
                <li><a href="#como-funciona" className="hover:text-white">Como funciona</a></li>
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
          <div className="flex flex-col justify-between gap-2 border-t border-white/10 px-6 py-5 text-xs sm:flex-row md:px-12">
            <p>© 2026 AULORA. Todos os direitos reservados.</p>
            <p>Conhecimento com direcção.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
