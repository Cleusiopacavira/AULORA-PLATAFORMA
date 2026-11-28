/** Esqueleto mostrado de imediato ao abrir uma página do dashboard, enquanto os dados carregam. */
export default function DashboardLoading() {
  return (
    <div className="animate-pulse space-y-8" role="status" aria-label="A carregar">
      <div className="space-y-3">
        <div className="h-8 w-56 rounded-lg bg-slate-200" />
        <div className="h-4 w-80 max-w-full rounded bg-slate-200/70" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-white ring-1 ring-slate-200" />
        ))}
      </div>
      <div className="h-72 rounded-2xl bg-white ring-1 ring-slate-200" />
    </div>
  );
}
