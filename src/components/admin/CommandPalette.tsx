"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { AdminArea } from "@/lib/admin/types";
import { ADMIN_NAV, allowed } from "./nav";

type Command = { id: string; label: string; hint: string; icon: IconName; run: () => void; keywords?: string };

/** Paleta de comandos do Control Center: Ctrl/⌘ + K. Só mostra o que o papel permite. */
export function CommandPalette({ role, areas }: { role: string; areas: AdminArea[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("aulora-admin-palette", onOpen);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("aulora-admin-palette", onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => {
      setOpen(false);
      router.push(href);
    };
    const list: Command[] = ADMIN_NAV.filter((i) => allowed(i, role, areas)).map((i) => ({
      id: i.href,
      label: i.label,
      hint: "Ir para",
      icon: i.icon,
      run: go(i.href),
      keywords: i.description,
    }));
    if (areas.includes("support")) list.push({ id: "mine", label: "Pedidos atribuídos a mim", hint: "Suporte", icon: "lifebuoy", run: go("/admin/support?estado=all&atribuido=me") });
    if (areas.includes("users")) list.push({ id: "inactive", label: "Utilizadores sem atividade (30 dias)", hint: "Utilizadores", icon: "users", run: go("/admin/users?filtro=inactive30") });
    if (areas.includes("analytics")) list.push({ id: "csv", label: "Exportar relatório da visão geral (CSV)", hint: "Relatório", icon: "download", run: () => { setOpen(false); const link = document.createElement("a"); link.href = "/admin/export/overview?p=30"; link.download = ""; link.click(); } });
    if (areas.includes("audit")) list.push({ id: "critical", label: "Alterações de papéis e permissões", hint: "Auditoria", icon: "history", run: go("/admin/audit?acao=user") });
    list.push({ id: "status", label: "Página de estado (o que os estudantes veem)", hint: "Público", icon: "activity", run: () => { setOpen(false); window.open("/estado", "_blank", "noopener"); } });
    list.push({ id: "platform", label: "Voltar à plataforma", hint: "Estudante", icon: "arrowRight", run: go("/dashboard") });
    return list;
  }, [role, areas, router]);

  const term = q.trim().toLowerCase();
  const filtered = term ? commands.filter((c) => `${c.label} ${c.hint} ${c.keywords ?? ""}`.toLowerCase().includes(term)) : commands;
  const userSearch: Command | null =
    term.length >= 2 && areas.includes("users")
      ? { id: "user-search", label: `Procurar utilizador «${q.trim()}»`, hint: "Pesquisa", icon: "search", run: () => { setOpen(false); router.push(`/admin/users?q=${encodeURIComponent(q.trim())}`); } }
      : null;
  const items = userSearch ? [userSearch, ...filtered] : filtered;
  const active = Math.min(index, Math.max(0, items.length - 1));

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[65] flex items-start justify-center bg-noite/40 px-4 pt-[12vh] backdrop-blur-[2px]" onClick={() => setOpen(false)}>
      <div role="dialog" aria-modal="true" aria-label="Comandos" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Icon name="search" size={17} className="text-slate-400" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(items.length - 1, i + 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(0, i - 1));
              }
              if (e.key === "Enter") items[active]?.run();
            }}
            placeholder="Ir para uma área, procurar um utilizador…"
            aria-label="Comando ou pesquisa"
            className="h-14 flex-1 bg-transparent text-sm outline-none"
          />
          <kbd className="rounded-md bg-nevoa px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">Esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {items.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-slate-500">Nada encontrado.</li>
          ) : (
            items.map((c, i) => (
              <li key={c.id} role="option" aria-selected={i === active}>
                <button
                  onMouseEnter={() => setIndex(i)}
                  onClick={c.run}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${i === active ? "bg-nevoa" : ""}`}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-noite ring-1 ring-slate-200">
                    <Icon name={c.icon} size={15} />
                  </span>
                  <span className="flex-1 font-medium">{c.label}</span>
                  <span className="text-xs text-slate-400">{c.hint}</span>
                </button>
              </li>
            ))
          )}
        </ul>
        <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400">↑ ↓ para escolher · Enter para abrir · Ctrl + K em qualquer página</p>
      </div>
    </div>
  );
}
