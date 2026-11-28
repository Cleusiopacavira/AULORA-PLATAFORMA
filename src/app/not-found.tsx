import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-nevoa px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-10 text-center shadow-xl shadow-slate-200/50">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-eletrico">Erro 404</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-noite">
          Página não encontrada.
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          O endereço que procuras não existe ou foi movido.
        </p>
        <Link
          href="/"
          className="mt-8 inline-block rounded-xl bg-eletrico px-6 py-3 text-sm font-bold text-white transition hover:bg-eletrico-escuro"
        >
          Voltar ao início
        </Link>
      </div>
    </main>
  );
}
