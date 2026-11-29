/** Esqueleto enquanto os dados do painel carregam. */
export default function AdminLoading() {
  return (
    <div className="animate-pulse space-y-6" role="status" aria-label="A carregar">
      <div className="h-8 w-56 rounded-lg bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-white ring-1 ring-slate-200" />
        ))}
      </div>
      <div className="h-80 rounded-2xl bg-white ring-1 ring-slate-200" />
    </div>
  );
}
