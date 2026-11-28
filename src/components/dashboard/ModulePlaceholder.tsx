type ModulePlaceholderProps = {
  name: string;
  description: string;
  planned: string[];
};

/**
 * Estado honesto para módulos cuja base de dados ainda não foi aprovada.
 * Não apresenta dados fictícios nem simula funcionalidades.
 */
export function ModulePlaceholder({ name, description, planned }: ModulePlaceholderProps) {
  return (
    <>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
        <p className="mt-2 text-sm text-slate-500">{description}</p>
      </div>

      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8">
        <span className="rounded-full bg-aurora-50 px-3 py-1 text-xs font-bold text-eletrico">
          Em preparação
        </span>
        <p className="mt-4 max-w-xl text-sm leading-6 text-slate-500">
          Este módulo ainda não está ativo. Fica disponível assim que a estrutura de dados
          correspondente for aprovada, para que tudo o que registares seja guardado em segurança
          e visível apenas para ti.
        </p>

        <p className="mt-6 text-xs font-bold uppercase tracking-widest text-slate-400">
          O que vai incluir
        </p>
        <ul className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
          {planned.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="mt-0.5 text-eletrico" aria-hidden>
                ✓
              </span>
              {item}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
