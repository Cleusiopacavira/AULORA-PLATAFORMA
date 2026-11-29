"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { getMyNotifications, markNotificationsRead } from "@/app/dashboard/notifications/actions";
import { NotificationRow } from "@/app/dashboard/notifications/NotificationsBoard";
import type { AppNotification } from "@/app/dashboard/notifications/types";

/** Sino do cabeçalho: lembretes recentes e contador de não lidas (atualiza a cada minuto). */
export function NotificationBell({ preview = false }: { preview?: boolean }) {
  const pathname = usePathname();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    if (preview || document.visibilityState === "hidden") return;
    getMyNotifications()
      .then((r) => {
        setItems(r.items.slice(0, 8));
        setUnread(r.unread);
      })
      .catch(() => {
        /* sem ligação: tenta no próximo ciclo */
      });
  }, [preview]);

  // Ao mudar de página, a cada minuto e quando a janela volta a ter foco.
  useEffect(() => {
    load();
  }, [load, pathname]);

  useEffect(() => {
    const t = setInterval(load, 60_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  // Fecha ao clicar fora ou com Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markAll() {
    setUnread(0);
    setItems((list) => list.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
    await markNotificationsRead();
  }

  function openOne(n: AppNotification) {
    setOpen(false);
    if (!n.read_at) {
      setUnread((u) => Math.max(0, u - 1));
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
      void markNotificationsRead([n.id]);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread ? `Notificações (${unread} por ler)` : "Notificações"}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 ring-1 ring-inset ring-slate-200 transition hover:bg-nevoa hover:text-noite"
      >
        <Icon name="bell" size={18} />
        {unread > 0 && (
          <span className="animate-scale-in absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-eletrico px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notificações"
          className="animate-scale-in fixed inset-x-3 top-[4.5rem] z-40 origin-top-right rounded-2xl bg-white p-2 shadow-xl ring-1 ring-slate-200 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between px-2 pb-1 pt-1.5">
            <p className="text-sm font-semibold">Notificações</p>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="text-xs font-medium text-eletrico hover:underline">
                Marcar todas como lidas
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-400">Sem lembretes por agora.</p>
          ) : (
            <ul className="max-h-[60vh] overflow-y-auto">
              {items.map((n) => (
                <NotificationRow key={n.id} n={n} compact onOpen={() => openOne(n)} />
              ))}
            </ul>
          )}
          <Link
            href="/dashboard/notifications"
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-nevoa hover:text-noite"
          >
            Definições e histórico <Icon name="arrowRight" size={14} />
          </Link>
        </div>
      )}
    </div>
  );
}
