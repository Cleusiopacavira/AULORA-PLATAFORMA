"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { addPlanToPlanner } from "@/app/dashboard/actions";
import type { PlanItem } from "@/lib/ai/plan";
import { formatKeyDayMonth, formatKeyWeekday, startOfWeek } from "@/lib/academic/format";
import { Icon } from "@/components/ui/Icon";
import { FormError, Input, Modal, Select, Spinner, SubjectDot, buttonStyles, useAction } from "@/components/dashboard/ui";

type SubjectOption = { id: string; name: string; color: string | null };
type Row = PlanItem & { key: number; selected: boolean };

/**
 * Botão "Adicionar ao Planner" por baixo de uma resposta da AULORA AI com um plano de estudo.
 * 1) Pede à IA que converta o plano em sessões; 2) o estudante revê/edita; 3) grava como eventos "Estudo".
 */
export function AddToPlanner({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [added, setAdded] = useState<{ count: number; week: string } | null>(null);
  const save = useAction();
  const abortRef = useRef<AbortController | null>(null);

  async function load() {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setLoadError("");
    setRows(null);
    try {
      const res = await fetch("/api/ai/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => null)) as
        | { items?: PlanItem[]; subjects?: SubjectOption[]; error?: string }
        | null;
      if (!res.ok || !data?.items) throw new Error(data?.error ?? "Não foi possível ler o plano. Tenta novamente.");
      setSubjects(data.subjects ?? []);
      setRows(data.items.map((item, i) => ({ ...item, key: i, selected: true })));
    } catch (err) {
      if (controller.signal.aborted) return;
      setLoadError(err instanceof Error ? err.message : "Não foi possível ler o plano. Tenta novamente.");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }

  function openDialog() {
    setOpen(true);
    save.setError("");
    if (!rows) load();
  }

  function close() {
    abortRef.current?.abort();
    setLoading(false);
    setOpen(false);
  }

  function update(key: number, patch: Partial<Row>) {
    setRows((current) => current?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);
  }

  const chosen = rows?.filter((r) => r.selected) ?? [];

  function submit() {
    const items: PlanItem[] = chosen.map(({ title, date, start, end, subject_id, description }) => ({
      title,
      date,
      start,
      end,
      subject_id,
      description,
    }));
    save.run(
      () => addPlanToPlanner(items),
      () => {
        const first = [...items].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];
        setAdded({ count: items.length, week: startOfWeek(first.date) });
        setOpen(false);
      }
    );
  }

  if (added) {
    return (
      <p className="animate-scale-in mt-3 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        <Icon name="check" size={16} className="shrink-0" />
        {added.count === 1 ? "1 sessão adicionada" : `${added.count} sessões adicionadas`} ao Planner.
        <Link href={`/dashboard/planner?semana=${added.week}`} className="font-semibold underline underline-offset-2">
          Ver no Planner
        </Link>
      </p>
    );
  }

  const selectAll = rows?.length ? rows.every((r) => r.selected) : false;

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="animate-fade-up mt-3 inline-flex h-9 items-center gap-2 rounded-lg bg-aurora-50 px-3 text-sm font-semibold text-eletrico ring-1 ring-inset ring-eletrico/20 transition hover:bg-aurora-100"
      >
        <Icon name="calendar" size={16} />
        Adicionar ao Planner
      </button>

      <Modal
        open={open}
        onClose={close}
        title="Adicionar ao Planner"
        description="Revê as sessões antes de adicionar. Ficam no Planner como sessões de Estudo."
        footer={
          <>
            <button type="button" onClick={close} className={buttonStyles.secondary}>
              Cancelar
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={loading || save.pending || chosen.length === 0}
              className={buttonStyles.primary}
            >
              {save.pending && <Spinner />}
              {chosen.length === 1 ? "Adicionar 1 sessão" : `Adicionar ${chosen.length} sessões`}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <FormError>{save.error}</FormError>

          {loading && (
            <div className="flex flex-col items-center gap-3 py-10 text-sm text-slate-500" role="status">
              <span className="text-eletrico">
                <Spinner />
              </span>
              A ler o plano e a preparar as sessões…
            </div>
          )}

          {!loading && loadError && (
            <div className="space-y-3">
              <FormError>{loadError}</FormError>
              <button type="button" onClick={load} className={buttonStyles.secondary}>
                Tentar novamente
              </button>
            </div>
          )}

          {!loading && rows && rows.length === 0 && (
            <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm leading-6 text-slate-600">
              Não encontrei sessões com dia e hora nesta resposta. Pede à AULORA AI um plano com datas e horas
              (ex.: &quot;Cria-me um plano de estudo para esta semana com horários&quot;).
            </p>
          )}

          {!loading && rows && rows.length > 0 && (
            <>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={selectAll}
                  onChange={(e) => setRows(rows.map((r) => ({ ...r, selected: e.target.checked })))}
                  className="h-4 w-4 accent-eletrico"
                />
                Selecionar todas ({rows.length})
              </label>

              <ul className="space-y-3">
                {rows.map((r, idx) => {
                  const subject = subjects.find((s) => s.id === r.subject_id);
                  return (
                    <li
                      key={r.key}
                      style={{ animationDelay: `${Math.min(idx, 10) * 50}ms` }}
                      className={`animate-fade-up rounded-xl p-3 ring-1 transition ${
                        r.selected ? "bg-white ring-slate-200" : "bg-slate-50 opacity-60 ring-slate-100"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) => update(r.key, { selected: e.target.checked })}
                          aria-label={`Incluir ${r.title}`}
                          className="mt-3.5 h-4 w-4 shrink-0 accent-eletrico"
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <SubjectDot color={subject?.color} />
                            {formatKeyWeekday(r.date)}, {formatKeyDayMonth(r.date)} · {r.start}–{r.end}
                          </p>
                          <Input
                            value={r.title}
                            onChange={(e) => update(r.key, { title: e.target.value })}
                            aria-label="Título da sessão"
                            maxLength={200}
                            disabled={!r.selected}
                          />
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.3fr_1fr_1fr]">
                            <Input
                              type="date"
                              value={r.date}
                              onChange={(e) => e.target.value && update(r.key, { date: e.target.value })}
                              aria-label="Data"
                              disabled={!r.selected}
                              className="col-span-2 sm:col-span-1"
                            />
                            <Input
                              type="time"
                              value={r.start}
                              onChange={(e) => e.target.value && update(r.key, { start: e.target.value })}
                              aria-label="Início"
                              disabled={!r.selected}
                            />
                            <Input
                              type="time"
                              value={r.end}
                              onChange={(e) => e.target.value && update(r.key, { end: e.target.value })}
                              aria-label="Fim"
                              disabled={!r.selected}
                            />
                          </div>
                          {subjects.length > 0 && (
                            <Select
                              value={r.subject_id ?? ""}
                              onChange={(e) => update(r.key, { subject_id: e.target.value || null })}
                              aria-label="Disciplina"
                              disabled={!r.selected}
                            >
                              <option value="">Sem disciplina</option>
                              {subjects.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </Select>
                          )}
                          {r.description && <p className="text-xs leading-5 text-slate-500">{r.description}</p>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
