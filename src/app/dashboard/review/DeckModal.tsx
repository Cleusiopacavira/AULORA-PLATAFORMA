"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { DeleteButton, Field, FormError, Input, Modal, Select, Spinner, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";
import { deleteDeck, saveDeck } from "./actions";

export type SubjectOption = { id: string; name: string; color: string | null };

export function DeckModal({
  open,
  onClose,
  subjects,
  deck,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  subjects: SubjectOption[];
  deck?: { id: string; title: string; description: string | null; subject_id: string | null };
  /** Ao editar: mostra "Apagar baralho" (apaga também os cartões). */
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(deck?.title ?? "");
  const [description, setDescription] = useState(deck?.description ?? "");
  const [subjectId, setSubjectId] = useState(deck?.subject_id ?? "");
  const save = useAction();
  const del = useAction();

  function submit(e: FormEvent) {
    e.preventDefault();
    save.run(
      async () => {
        const r = await saveDeck({ id: deck?.id, title, description, subject_id: subjectId || null });
        if (r.ok && !deck) router.push(`/dashboard/review/${r.id}`);
        return r;
      },
      () => {
        onClose();
        router.refresh();
      }
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={deck ? "Editar baralho" : "Novo baralho"}
      description="Um baralho junta cartões sobre o mesmo tema."
      footer={
        <>
          {deck && onDeleted && (
            <DeleteButton pending={del.pending} label="Apagar baralho" onConfirm={() => del.run(() => deleteDeck(deck.id), onDeleted)} />
          )}
          <button type="button" onClick={onClose} className={buttonStyles.ghost}>
            Cancelar
          </button>
          <button type="submit" form="deck-form" disabled={save.pending} className={buttonStyles.primary}>
            {save.pending && <Spinner />} {deck ? "Guardar" : "Criar baralho"}
          </button>
        </>
      }
    >
      <form id="deck-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError>{save.error || del.error}</FormError>
        <Field label="Nome" htmlFor="deck-title">
          <Input id="deck-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Derivadas" maxLength={120} autoFocus />
        </Field>
        <Field label="Disciplina (opcional)" htmlFor="deck-subject" hint="Ligado a uma disciplina, o baralho acelera a revisão antes dos testes dela.">
          <Select id="deck-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Sem disciplina</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Descrição (opcional)" htmlFor="deck-desc">
          <Textarea id="deck-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={2} />
        </Field>
      </form>
    </Modal>
  );
}
