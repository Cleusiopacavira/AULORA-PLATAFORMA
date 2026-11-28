import type { ReactNode } from "react";
import { Logo, SYMBOL_PATHS } from "@/components/ui/Logo";

type AuthSplitLayoutProps = {
  /** Conteúdo do painel escuro (só em ecrãs grandes). */
  panel: {
    eyebrow: string;
    title: string;
    description?: string;
    extra?: ReactNode;
  };
  /** Ligação no canto superior direito (ex.: "Já tens conta? Entrar"). */
  topRight?: ReactNode;
  children: ReactNode;
};

/** Layout dividido das páginas de entrada e registo: painel Tinta + formulário. */
export function AuthSplitLayout({ panel, topRight, children }: AuthSplitLayoutProps) {
  return (
    <main className="flex min-h-screen bg-white">
      <section className="relative hidden w-[46%] max-w-[680px] flex-col justify-between overflow-hidden bg-tinta p-12 text-white lg:flex">
        <Logo tone="dark" />

        <svg
          aria-hidden
          viewBox="0 0 64 67"
          className="pointer-events-none absolute -right-24 bottom-0 h-[38%] w-auto"
        >
          <path d={SYMBOL_PATHS.a} fill="#0B1B3F" />
          <path d={SYMBOL_PATHS.sun} fill="#2F6BFF" />
        </svg>

        <div className="relative max-w-md">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-eletrico-claro">
            {panel.eyebrow}
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            {panel.title}
          </h1>
          {panel.description && (
            <p className="mt-5 text-base leading-7 text-slate-300">{panel.description}</p>
          )}
          {panel.extra}
        </div>

        <p className="relative text-sm text-slate-500">© 2026 AULORA. Todos os direitos reservados.</p>
      </section>

      <section className="flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-4 px-6 py-6 sm:px-10">
          <Logo className="lg:hidden" />
          <div className="ml-auto text-sm text-slate-500">{topRight}</div>
        </div>

        <div className="flex flex-1 items-start justify-center px-6 pb-12 pt-6 sm:px-10 lg:items-center lg:pt-0">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
      </section>
    </main>
  );
}
