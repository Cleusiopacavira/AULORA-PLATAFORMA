"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";

type Item = { id: string; title: string; body: string; level: "info" | "warning" | "success" };

const STYLE = {
  info: { box: "bg-aurora-50 text-noite ring-aurora-100", icon: "bell" as const, color: "text-eletrico" },
  warning: { box: "bg-amber-50 text-amber-900 ring-amber-100", icon: "alert" as const, color: "text-amber-600" },
  success: { box: "bg-emerald-50 text-emerald-900 ring-emerald-100", icon: "sparkles" as const, color: "text-emerald-600" },
};
const KEY = "aulora-anuncios-fechados";

/** Anúncios da equipa AULORA no topo do painel; cada estudante pode fechá-los (fica lembrado no browser). */
export function AnnouncementBanner({ items }: { items: Item[] }) {
  // Começa vazio no servidor e no 1.º render do cliente (sem diferenças de hidratação).
  const [dismissed, setDismissed] = useState<string[] | null>(null);

  useEffect(() => {
    let saved: string[] = [];
    try {
      saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única do armazenamento do browser
    setDismissed(Array.isArray(saved) ? saved : []);
  }, []);

  if (dismissed === null) return null;
  const visible = items.filter((a) => !dismissed.includes(a.id));
  if (!visible.length) return null;

  function close(id: string) {
    const next = [...(dismissed ?? []), id].slice(-50);
    setDismissed(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  }

  return (
    <div className="space-y-2">
      {visible.map((a) => {
        const s = STYLE[a.level] ?? STYLE.info;
        return (
          <div key={a.id} role="status" className={`animate-fade-up flex items-start gap-3 rounded-2xl px-4 py-3 ring-1 ${s.box}`}>
            <Icon name={s.icon} size={18} className={`mt-0.5 shrink-0 ${s.color}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{a.title}</p>
              {a.body && <p className="mt-0.5 text-sm opacity-80">{a.body}</p>}
            </div>
            <button
              type="button"
              onClick={() => close(a.id)}
              aria-label="Fechar anúncio"
              className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg opacity-60 transition hover:bg-white/60 hover:opacity-100"
            >
              <Icon name="plus" size={16} className="rotate-45" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
