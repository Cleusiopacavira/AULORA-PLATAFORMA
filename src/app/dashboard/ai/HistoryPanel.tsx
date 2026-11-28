"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { addDays, dayKey } from "@/lib/academic/format";
import type { ActionResult } from "@/app/dashboard/actions";

export type ConversationItem = { id: string; title: string; updated_at: string };

function groupLabel(iso: string, todayKey: string): string {
  const key = dayKey(iso);
  if (key === todayKey) return "Hoje";
  if (key === addDays(todayKey, -1)) return "Ontem";
  if (key > addDays(todayKey, -7)) return "Últimos 7 dias";
  if (key > addDays(todayKey, -30)) return "Últimos 30 dias";
  return "Mais antigas";
}

export function HistoryPanel({
  conversations,
  currentId,
  local,
  onNew,
  onOpen,
  onDeleted,
  onRenamed,
  renameConversation,
  deleteConversation,
}: {
  conversations: ConversationItem[];
  currentId: string | null;
  /** true = guardado só neste browser (as tabelas do histórico ainda não existem no Supabase). */
  local: boolean;
  onNew: () => void;
  onOpen: (id: string) => void;
  onDeleted: (id: string) => void;
  onRenamed: (id: string, title: string) => void;
  renameConversation: (id: string, title: string) => Promise<ActionResult>;
  deleteConversation: (id: string) => Promise<ActionResult>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const todayKey = dayKey(new Date());
  const groups: { label: string; items: ConversationItem[] }[] = [];
  for (const c of conversations) {
    const label = groupLabel(c.updated_at, todayKey);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(c);
    else groups.push({ label, items: [c] });
  }

  function startRename(c: ConversationItem) {
    setConfirming(null);
    setEditing(c.id);
    setDraft(c.title);
    setError("");
  }

  function saveRename(e: FormEvent, id: string) {
    e.preventDefault();
    const title = draft.trim();
    const before = conversations.find((c) => c.id === id)?.title;
    setEditing(null);
    if (!title || title === before) return;
    onRenamed(id, title);
    startTransition(async () => {
      const result = await renameConversation(id, title).catch(() => null);
      if (!result?.ok) {
        if (before) onRenamed(id, before);
        setError(result && !result.ok ? result.error : "Sem ligação ao servidor.");
      }
    });
  }

  function remove(id: string) {
    setConfirming(null);
    setError("");
    startTransition(async () => {
      const result = await deleteConversation(id).catch(() => null);
      if (result?.ok) onDeleted(id);
      else setError(result && !result.ok ? result.error : "Sem ligação ao servidor.");
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-slate-100 p-4">
        <button
          type="button"
          onClick={onNew}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-eletrico text-sm font-semibold text-white transition hover:bg-eletrico-escuro"
        >
          <Icon name="plus" size={16} /> Nova conversa
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {error && (
          <p role="alert" className="mx-1 mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}

        {conversations.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-10 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-aurora-50 text-eletrico">
              <Icon name="message" size={18} />
            </span>
            <p className="mt-3 text-sm font-medium text-noite">Ainda sem conversas</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              As tuas conversas com a AULORA AI ficam guardadas aqui{local ? ", neste dispositivo" : ""}.
            </p>
          </div>
        ) : (
          <nav aria-label="Histórico de conversas" className="space-y-5">
            {groups.map((g) => (
              <div key={g.label}>
                <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.label}</p>
                <ul className="space-y-0.5">
                  {g.items.map((c) => {
                    const active = c.id === currentId;
                    if (editing === c.id) {
                      return (
                        <li key={c.id}>
                          <form onSubmit={(e) => saveRename(e, c.id)}>
                            <input
                              autoFocus
                              value={draft}
                              onChange={(e) => setDraft(e.target.value.slice(0, 120))}
                              onBlur={(e) => saveRename(e, c.id)}
                              onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                              aria-label="Nome da conversa"
                              className="h-9 w-full rounded-lg border border-eletrico bg-white px-2.5 text-sm text-noite outline-none ring-4 ring-eletrico/15"
                            />
                          </form>
                        </li>
                      );
                    }
                    if (confirming === c.id) {
                      return (
                        <li key={c.id} className="animate-scale-in rounded-lg bg-red-50 px-2.5 py-2">
                          <p className="truncate text-xs text-red-800">
                            Apagar «{c.title}»?
                          </p>
                          <div className="mt-1.5 flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => remove(c.id)}
                              disabled={pending}
                              className="h-7 rounded-md bg-red-600 px-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                            >
                              Apagar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirming(null)}
                              className="h-7 rounded-md px-2.5 text-xs font-medium text-slate-600 hover:bg-white"
                            >
                              Cancelar
                            </button>
                          </div>
                        </li>
                      );
                    }
                    return (
                      <li key={c.id} className="animate-fade-in group relative">
                        <button
                          type="button"
                          onClick={() => onOpen(c.id)}
                          aria-current={active ? "page" : undefined}
                          className={`flex h-9 w-full items-center rounded-lg pl-2.5 pr-16 text-left text-sm transition ${
                            active ? "bg-aurora-50 font-semibold text-eletrico" : "text-slate-600 hover:bg-slate-50 hover:text-noite"
                          }`}
                        >
                          <span className="truncate">{c.title}</span>
                        </button>
                        <div
                          className={`absolute inset-y-0 right-1 flex items-center gap-0.5 transition ${
                            active ? "opacity-100" : "opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => startRename(c)}
                            aria-label={`Mudar o nome de ${c.title}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white hover:text-noite"
                          >
                            <Icon name="pencil" size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(null);
                              setConfirming(c.id);
                            }}
                            aria-label={`Apagar ${c.title}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white hover:text-red-600"
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        )}
      </div>

      {local && conversations.length > 0 && (
        <p className="border-t border-slate-100 px-4 py-3 text-[11px] leading-4 text-slate-400">
          As conversas ficam guardadas neste dispositivo.
        </p>
      )}
    </div>
  );
}
