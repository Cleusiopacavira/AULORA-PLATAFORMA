"use client";

import Link from "next/link";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-nevoa px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-10 text-center shadow-xl shadow-slate-200/50">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-eletrico">Erro</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-noite">
          Algo correu mal.
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          Ocorreu um erro inesperado. Tenta novamente; se o problema persistir, volta mais tarde.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-eletrico px-6 py-3 text-sm font-bold text-white transition hover:bg-eletrico-escuro"
          >
            Tentar novamente
          </button>
          <Link
            href="/"
            className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            Início
          </Link>
        </div>
      </div>
    </main>
  );
}
