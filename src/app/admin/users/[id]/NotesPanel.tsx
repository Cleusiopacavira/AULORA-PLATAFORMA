"use client";

import { useState, type FormEvent } from "react";
import { addNote, deleteNote } from "@/app/admin/actions";
import type { AdminNote } from "@/lib/admin/types";
import { Icon } from "@/components/ui/Icon";
import { FormError, Spinner, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";
import { formatDateTime } from "@/components/admin/ui";

/** Notas internas da equipa sobre o utilizador (o estudante nunca as vê). */
export function NotesPanel({ userId, notes, available }: { userId: string; notes: AdminNote[]; available: boolean }) {
  const [body, setBody] = useState("");
  const add = useAction();
  const remove = useAction();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    add.run(() => addNote(userId, body), () => setBody(""));
  }

  return (
    <section className="rounded-2xl bg-white ring-1 ring-slate-200/80">
      <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-5">
        <h2 className="text-base font-semibold">Notas internas</h2>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
          <Icon name="eyeOff" size={13} /> Só a equipa vê
        </span>
      </div>

      {!available ? (
        <p className="px-5 pb-5 pt-2 text-sm text-slate-500">Executa o SQL 05 para ativar as notas internas.</p>
      ) : (
        <>
          <form onSubmit={submit} className="space-y-2 px-5 pt-3">
            <FormError>{add.error || remove.error}</FormError>
            <label htmlFor="note" className="sr-only">
              Nova nota
            </label>
            <Textarea id="note" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={2} placeholder="Ex.: Contactou o suporte sobre o código de confirmação." />
            <div className="flex justify-end">
              <button type="submit" disabled={add.pending || !body.trim()} className={buttonStyles.secondary}>
                {add.pending ? <Spinner /> : <Icon name="plus" size={15} />} Adicionar nota
              </button>
            </div>
          </form>

          {notes.length === 0 ? (
            <p className="px-5 pb-5 pt-3 text-sm text-slate-400">Ainda sem notas.</p>
          ) : (
            <ol className="space-y-3 px-5 pb-5 pt-4">
              {notes.map((n) => (
                <li key={n.id} className="group rounded-xl bg-nevoa px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="whitespace-pre-wrap text-sm leading-6">{n.body}</p>
                    <button
                      type="button"
                      onClick={() => remove.run(() => deleteNote(n.id))}
                      disabled={remove.pending}
                      aria-label="Apagar nota"
                      title="Apagar nota (só o autor ou um super admin)"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-100 transition hover:bg-white hover:text-red-600 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {n.author_email ?? "Admin removido"} · {formatDateTime(n.created_at)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
