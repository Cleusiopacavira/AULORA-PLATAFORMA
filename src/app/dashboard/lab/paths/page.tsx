import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/supabase/user";
import { getLabProgress } from "@/lib/lab/queries";
import { PATHS } from "@/lib/lab/paths";

export const metadata: Metadata = { title: "Percursos · AULORA Lab" };

export default async function PathsPage() {
  const user = await getCurrentUser();
  const progress = user.preview ? { items: new Set<string>(), available: true } : await getLabProgress();

  return (
    <div className="space-y-6">
      <header>
        <Link href="/dashboard/lab" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-eletrico">
          <Icon name="chevronLeft" size={14} /> AULORA Lab
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Percursos</h1>
        <p className="mt-1 text-sm text-slate-500">Do iniciante ao avançado. Cada passo é uma prática com correção automática; o progresso fica guardado.</p>
      </header>

      {!progress.available && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" /> O progresso ainda não é guardado: falta preparar o Lab na base de dados (SQL 16). Podes praticar à mesma.
        </p>
      )}

      {PATHS.map((p) => {
        const total = p.steps.length;
        const count = p.steps.filter((s) => progress.items.has(s.item)).length;
        const pct = Math.round((count / total) * 100);
        return (
          <section key={p.level} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">{p.title}</h2>
                <p className="mt-1 text-sm text-slate-500">{p.text}</p>
              </div>
              <span className="text-sm font-semibold text-noite">
                {count}/{total}
              </span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Progresso: ${p.title}`}>
              <div className="h-full rounded-full bg-eletrico" style={{ width: `${pct}%` }} />
            </div>
            <ol className="mt-4 divide-y divide-slate-100">
              {p.steps.map((s, i) => {
                const ok = progress.items.has(s.item);
                return (
                  <li key={s.item}>
                    <Link href={s.href} className="group flex items-center gap-3 py-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${ok ? "bg-emerald-100 text-emerald-700" : "bg-nevoa text-slate-500"}`}
                      >
                        {ok ? <Icon name="check" size={14} /> : i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium group-hover:text-eletrico">{s.title}</span>
                        <span className="block text-xs text-slate-500">{s.kind}</span>
                      </span>
                      <Icon name="arrowRight" size={15} className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-eletrico" />
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
