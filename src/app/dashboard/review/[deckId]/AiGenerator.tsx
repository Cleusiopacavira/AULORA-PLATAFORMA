"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/dashboard/Markdown";
import { FormError, Select, Spinner, Textarea, buttonStyles, useAction } from "@/components/dashboard/ui";
import { REVIEW_LIMITS, type CardDraft } from "@/lib/review/cards";
import { addCards } from "../actions";

type Draft = CardDraft & { keep: boolean; editing: boolean };

export function AiGenerator({ deckId, disabled, onSaved }: { deckId: string; disabled: boolean; onSaved: () => void }) {
  const [source, setSource] = useState("");
  const [count, setCount] = useState(12);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const abort = useRef<AbortController | null>(null);
  const save = useAction();
  const chosen = drafts.filter((d) => d.keep && d.front.trim() && d.back.trim());

  async function generate() {
    setError("");
    setSavedMsg("");
    if (source.trim().length < 3) {
      setError("Escreve um tema ou cola os teus apontamentos.");
      return;
    }
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setLoading(true);
    try {
      const res = await fetch("/api/ai/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, count, deckId }),
        signal: ctrl.signal,
      });
      const data = (await res.json().catch(() => ({}))) as { cards?: CardDraft[]; error?: string };
      if (!res.ok || !data.cards) throw new Error(data.error || "Não foi possível gerar os cartões.");
      setDrafts(data.cards.map((c) => ({ ...c, keep: true, editing: false })));
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message || "Sem ligação ao servidor.");
    } finally {
      setLoading(false);
    }
  }

  function patch(i: number, change: Partial<Draft>) {
    setDrafts((list) => list.map((d, j) => (j === i ? { ...d, ...change } : d)));
  }

  function saveChosen() {
    setSavedMsg("");
    save.run(
      async () => {
        const r = await addCards(deckId, chosen.map(({ front, back }) => ({ front, back })));
        if (r.ok) setSavedMsg(`${r.added} ${r.added === 1 ? "cartão guardado" : "cartões guardados"}.`);
        return r;
      },
      () => {
        setDrafts([]);
        setSource("");
        onSaved();
      }
    );
  }

  return (
    <div className="space-y-4">
      <FormError>{error}</FormError>
      {savedMsg && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <Icon name="check" size={16} /> {savedMsg}
        </p>
      )}

      <div>
        <label htmlFor="ai-source" className="mb-1.5 block text-sm font-medium">
          Apontamentos ou tema
        </label>
        <Textarea
          id="ai-source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          rows={5}
          maxLength={REVIEW_LIMITS.sourceMaxChars}
          placeholder={"Ex.: “Regras de derivação” ou cola aqui um resumo da aula…"}
          disabled={disabled || loading}
        />
        <p className="mt-1 text-right text-xs text-slate-400">
          {source.length.toLocaleString("pt-PT")}/{REVIEW_LIMITS.sourceMaxChars.toLocaleString("pt-PT")}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-40">
          <Select aria-label="Quantos cartões" value={count} onChange={(e) => setCount(Number(e.target.value))} disabled={disabled || loading}>
            {[6, 10, 12, 15, 20, 25].map((n) => (
              <option key={n} value={n}>
                {n} cartões
              </option>
            ))}
          </Select>
        </div>
        <button type="button" onClick={generate} disabled={disabled || loading} className={buttonStyles.primary}>
          {loading ? <Spinner /> : <Icon name="sparkles" size={16} />} {loading ? "A gerar…" : drafts.length ? "Gerar outra vez" : "Gerar cartões"}
        </button>
        {loading && (
          <button type="button" onClick={() => abort.current?.abort()} className={buttonStyles.ghost}>
            Cancelar
          </button>
        )}
      </div>

      {drafts.length > 0 && (
        <div className="animate-fade-up space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600">
              Revê os cartões: desmarca os que não queres e corrige o que for preciso.
            </p>
            <button
              type="button"
              onClick={() => setDrafts((l) => l.map((d) => ({ ...d, keep: chosen.length !== drafts.length })))}
              className="text-xs font-medium text-eletrico hover:underline"
            >
              {chosen.length === drafts.length ? "Desmarcar todos" : "Marcar todos"}
            </button>
          </div>
          <ul className="space-y-2">
            {drafts.map((d, i) => (
              <li key={i} className={`rounded-xl p-3 ring-1 transition ${d.keep ? "bg-white ring-slate-200" : "bg-nevoa/60 opacity-60 ring-transparent"}`}>
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={d.keep}
                    onChange={(e) => patch(i, { keep: e.target.checked })}
                    aria-label={`Guardar o cartão ${i + 1}`}
                    className="mt-1 h-4 w-4 shrink-0 accent-eletrico"
                  />
                  {d.editing ? (
                    <div className="flex-1 space-y-2">
                      <Textarea aria-label="Pergunta" value={d.front} onChange={(e) => patch(i, { front: e.target.value })} rows={2} maxLength={REVIEW_LIMITS.frontMax} />
                      <Textarea aria-label="Resposta" value={d.back} onChange={(e) => patch(i, { back: e.target.value })} rows={3} maxLength={REVIEW_LIMITS.backMax} />
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1 text-sm [&_p]:my-0">
                      <div className="font-medium">
                        <Markdown text={d.front} />
                      </div>
                      <div className="mt-1 text-slate-600">
                        <Markdown text={d.back} />
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => patch(i, { editing: !d.editing })}
                    aria-label={d.editing ? "Concluir edição" : "Editar cartão"}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-nevoa hover:text-noite"
                  >
                    <Icon name={d.editing ? "check" : "pencil"} size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <FormError>{save.error}</FormError>
          <button type="button" onClick={saveChosen} disabled={!chosen.length || save.pending} className={`${buttonStyles.primary} w-full sm:w-auto`}>
            {save.pending ? <Spinner /> : <Icon name="check" size={16} />} Guardar {chosen.length} {chosen.length === 1 ? "cartão" : "cartões"}
          </button>
        </div>
      )}
    </div>
  );
}
