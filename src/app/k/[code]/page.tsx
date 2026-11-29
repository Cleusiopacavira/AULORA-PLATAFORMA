import { cache, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/ui/Logo";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/dashboard/Markdown";

/*
 * Página pública de uma explicação do Kamba partilhada com a turma.
 * Mostra só o conteúdo (sem quem a criou). As resoluções dos exercícios ficam para quem cria conta.
 */

type Shared = {
  title: string;
  subject: string | null;
  explanation: string;
  summary: string[];
  exercises: { question: string; solution: string }[];
  cards: number;
  views: number;
};

// Uma só leitura por pedido (metadados + página), para contar a visita uma vez.
const getShared = cache(async (code: string): Promise<Shared | null> => {
  if (!/^[A-Za-z0-9_-]{10,16}$/.test(code)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kamba_shared", { p_code: code });
  if (error || !data) return null;
  return data as Shared;
});

export async function generateMetadata({ params }: PageProps<"/k/[code]">): Promise<Metadata> {
  const { code } = await params;
  const s = await getShared(code);
  const title = s ? `${s.title} — explicado pelo Kamba` : "Explicação do Kamba";
  const description = s?.summary?.[0] ?? "Um colega partilhou contigo uma explicação da AULORA. Tira foto ao quadro e o Kamba explica-te tudo.";
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "article" },
  };
}

export default function SharedKambaPage({ params }: PageProps<"/k/[code]">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-nevoa" />}>
      <SharedKamba params={params} />
    </Suspense>
  );
}

async function SharedKamba({ params }: { params: PageProps<"/k/[code]">["params"] }) {
  const { code } = await params;
  const s = await getShared(code);
  if (!s) notFound();

  return (
    <main className="min-h-screen bg-nevoa text-noite">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-5">
          <Logo />
          <Link href="/register" className="inline-flex h-10 items-center gap-2 rounded-xl bg-eletrico px-4 text-sm font-semibold text-white transition hover:bg-eletrico-escuro">
            Criar conta grátis
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-6 px-5 py-8 md:py-12">
        <div className="animate-fade-up">
          <p className="inline-flex items-center gap-2 rounded-full bg-aurora-50 px-3 py-1 text-xs font-semibold text-eletrico">
            <Icon name="share" size={12} /> Um colega partilhou contigo
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">{s.title}</h1>
          <p className="mt-2 text-sm text-slate-500">
            {s.subject ? `${s.subject} · ` : ""}Explicado pelo Kamba, a partir de uma foto do quadro
          </p>
        </div>

        {s.summary?.length > 0 && (
          <section className="rounded-3xl bg-noite p-6 text-white md:p-7">
            <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-eletrico-claro">Em resumo</h2>
            <ul className="mt-3 space-y-2.5">
              {s.summary.map((line, i) => (
                <li key={i} className="flex gap-2.5 text-sm leading-6 text-slate-200 [&_p]:my-0">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-eletrico-claro" />
                  <span className="min-w-0">
                    <Markdown text={line} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <article className="rounded-3xl bg-white p-6 text-[15px] leading-7 ring-1 ring-slate-200/80 md:p-9">
          <Markdown text={s.explanation} />
        </article>

        {s.exercises?.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-semibold">Testa-te</h2>
            <ol className="space-y-3">
              {s.exercises.map((ex, i) => (
                <li key={i} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Exercício {i + 1}</p>
                  <div className="mt-2 text-sm font-medium [&_p]:my-1">
                    <Markdown text={ex.question} />
                  </div>
                  <Link href="/register" className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-nevoa px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-aurora-50 hover:text-eletrico">
                    <Icon name="eye" size={15} /> Ver resolução (conta grátis)
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Convite */}
        <section className="rounded-3xl bg-noite px-6 py-10 text-center text-white md:px-10">
          <Icon name="camera" size={26} className="mx-auto text-eletrico-claro" />
          <h2 className="mt-4 text-2xl font-semibold tracking-tight md:text-3xl">Tira foto ao teu quadro. O Kamba explica-te tudo.</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-300">
            Explicações passo a passo, exercícios com resolução{s.cards ? `, ${s.cards} cartões de revisão` : ""} e as datas dos testes direto na tua agenda. Grátis para estudantes.
          </p>
          <Link href="/register" className="mt-6 inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-noite transition hover:bg-nevoa">
            Começar grátis <Icon name="arrowRight" size={16} />
          </Link>
        </section>

        <p className="text-center text-xs text-slate-400">
          Conteúdo gerado por IA a partir de apontamentos de estudantes: confirma sempre com o teu professor.
        </p>
      </div>
    </main>
  );
}
