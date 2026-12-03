"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { formatDate, number } from "@/components/admin/ui";
import type { SharedNote } from "@/lib/admin/modules";
import { unshareKamba } from "../actions";

export function SharedList({ items, query, error, preview }: { items: SharedNote[]; query: string; error: string; preview: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState(query);
  const [target, setTarget] = useState<SharedNote | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function confirm() {
    if (!target) return;
    setBusy(true);
    setMsg("");
    const r = await unshareKamba(target.id, reason);
    setBusy(false);
    if (!r.ok) return setMsg(r.error);
    setTarget(null);
    setReason("");
    router.refresh();
  }

  return (
    <div className="px-5 pb-5 pt-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          router.push(q.trim() ? `/admin/modules?q=${encodeURIComponent(q.trim())}` : "/admin/modules");
        }}
        className="flex gap-2"
      >
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Procurar por título ou email…"
          aria-label="Procurar links"
          className="h-10 w-full max-w-sm rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-eletrico focus:ring-4 focus:ring-eletrico/15"
        />
        <button type="submit" className="h-10 rounded-xl px-4 text-sm font-medium ring-1 ring-inset ring-slate-200 hover:bg-nevoa">
          Procurar
        </button>
      </form>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {msg && <p className="mt-3 text-sm text-red-600">{msg}</p>}

      {items.length === 0 ? (
        <p className="mt-5 text-sm text-slate-400">{query ? "Nada encontrado." : "Ainda não há explicações partilhadas."}</p>
      ) : (
        <div className="mt-4 relative overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="py-2 pr-4 font-semibold">Explicação</th>
                <th className="py-2 pr-4 font-semibold">Estudante</th>
                <th className="py-2 pr-4 text-right font-semibold">Visitas</th>
                <th className="py-2 pr-4 font-semibold">Partilhada</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((n) => (
                <tr key={n.id}>
                  <td className="py-3 pr-4">
                    <a href={`/k/${n.share_code}`} target="_blank" rel="noopener" className="font-medium hover:text-eletrico">
                      {n.title}
                    </a>
                    {n.subject && <p className="text-xs text-slate-400">{n.subject}</p>}
                  </td>
                  <td className="py-3 pr-4">
                    <Link href={`/admin/users/${n.user_id}`} className="text-slate-600 hover:text-eletrico">
                      {n.user_email ?? "—"}
                    </Link>
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">{number(n.views)}</td>
                  <td className="py-3 pr-4 text-slate-500">{formatDate(n.shared_at)}</td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      disabled={preview}
                      onClick={() => {
                        setTarget(n);
                        setMsg("");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Icon name="eyeOff" size={13} /> Desligar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {target && (
        <div className="mt-4 rounded-xl bg-red-50 p-4 ring-1 ring-red-100">
          <p className="text-sm font-semibold text-red-900">Desligar o link de “{target.title}”?</p>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            placeholder="Motivo (fica na auditoria). Ex.: conteúdo impróprio"
            aria-label="Motivo"
            className="mt-3 h-10 w-full rounded-xl border border-red-200 bg-white px-3.5 text-sm outline-none focus:border-red-400"
          />
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={confirm} disabled={busy} className="h-9 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
              {busy ? "A desligar…" : "Sim, desligar"}
            </button>
            <button type="button" onClick={() => setTarget(null)} className="h-9 rounded-xl px-4 text-sm font-medium text-slate-600 hover:bg-white">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
