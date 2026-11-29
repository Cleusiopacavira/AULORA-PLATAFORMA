"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { FormError, Input, Select, SubjectDot, buttonStyles } from "@/components/dashboard/ui";
import { compressImage } from "@/lib/kamba/compress";

export type KambaListItem = { id: string; title: string; subject_id: string | null; created_at: string; shared: boolean; cards: number };
type Subject = { id: string; name: string; color: string | null };

const STEPS = ["A ler o quadro…", "A perceber a matéria…", "A preparar a explicação…", "A criar exercícios…", "A fazer os cartões de revisão…", "Quase pronto…"];
const dateFmt = new Intl.DateTimeFormat("pt-PT", { timeZone: "Africa/Luanda", day: "numeric", month: "short" });

export function KambaHome({ notes, subjects, available, preview }: { notes: KambaListItem[]; subjects: Subject[]; available: boolean; preview: boolean }) {
  const router = useRouter();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [preview64, setPreview64] = useState<string | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  // Mensagens a rodar enquanto o Kamba trabalha.
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 2800);
    return () => clearInterval(t);
  }, [busy]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      setPreview64(await compressImage(file));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function explain() {
    if (!preview64 || busy) return;
    if (preview) {
      setError("Modo de pré-visualização: o Kamba não está ligado.");
      return;
    }
    setBusy(true);
    setStep(0);
    setError("");
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await fetch("/api/kamba/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: preview64, note, subjectId: subjectId || null }),
        signal: ctrl.signal,
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !data.id) throw new Error(data.error || "O Kamba não conseguiu ler a foto.");
      router.push(`/dashboard/kamba/${data.id}`);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message || "Sem ligação ao servidor.");
      setBusy(false);
    }
  }

  return (
    <>
      {/* Herói */}
      <section className="relative isolate overflow-hidden rounded-3xl bg-noite px-6 py-8 text-white md:px-10 md:py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-eletrico-claro">Kamba · o teu colega de estudo</p>
        <h1 className="mt-3 max-w-2xl text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
          Tira foto ao quadro.
          <br />
          <span className="text-eletrico-claro">O Kamba explica-te tudo.</span>
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">
          Explicação passo a passo, resumo, exercícios parecidos, cartões para a Revisão e as datas de testes que estavam no quadro, em segundos.
        </p>

        {!preview64 ? (
          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              disabled={!available}
              className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-eletrico px-5 text-[15px] font-semibold text-white transition hover:bg-eletrico-claro disabled:opacity-50"
            >
              <Icon name="camera" size={20} /> Tirar foto
            </button>
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              disabled={!available}
              className="inline-flex h-12 items-center gap-2.5 rounded-xl px-5 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/10 disabled:opacity-50"
            >
              <Icon name="image" size={20} /> Escolher da galeria
            </button>
          </div>
        ) : null}
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      </section>

      {!available && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">O Kamba ainda está a ser preparado. Volta mais tarde.</p>}
      <FormError>{error}</FormError>

      {/* Foto escolhida */}
      {preview64 && (
        <section className="animate-fade-up grid gap-5 rounded-3xl bg-white p-5 ring-1 ring-slate-200/80 md:grid-cols-5 md:p-6">
          <div className="relative overflow-hidden rounded-2xl bg-nevoa md:col-span-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview64} alt="Foto escolhida" className={`max-h-80 w-full object-contain transition ${busy ? "scale-[1.02] blur-[1px]" : ""}`} />
            {busy && (
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="animate-kamba-scan absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-eletrico/35 to-transparent" />
              </div>
            )}
          </div>
          <div className="flex flex-col md:col-span-3">
            {busy ? (
              <div className="flex flex-1 flex-col items-center justify-center py-8 text-center" role="status" aria-live="polite">
                <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-noite text-eletrico-claro">
                  <Icon name="sparkles" size={26} className="animate-pulse" />
                </span>
                <p key={step} className="animate-fade-up mt-4 text-base font-semibold">{STEPS[step]}</p>
                <p className="mt-1 text-sm text-slate-500">Normalmente demora 5 a 20 segundos.</p>
                <button type="button" onClick={() => { abort.current?.abort(); setBusy(false); }} className={`${buttonStyles.ghost} mt-4`}>
                  Cancelar
                </button>
              </div>
            ) : (
              <>
                <h2 className="text-base font-semibold">Pronto para o Kamba?</h2>
                <div className="mt-4 space-y-3">
                  {subjects.length > 0 && (
                    <Select aria-label="Disciplina" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                      <option value="">Disciplina: o Kamba adivinha</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  )}
                  <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="O que não percebeste? (opcional) Ex.: o passo 3" aria-label="Nota para o Kamba" />
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  <button type="button" onClick={explain} className={`${buttonStyles.primary} h-12 flex-1 text-base`}>
                    <Icon name="sparkles" size={18} /> Explica-me
                  </button>
                  <button type="button" onClick={() => setPreview64(null)} className={`${buttonStyles.secondary} h-12`}>
                    Outra foto
                  </button>
                </div>
                <p className="mt-3 text-xs text-slate-400">A foto não fica guardada: só a explicação.</p>
              </>
            )}
          </div>
        </section>
      )}

      {/* Histórico */}
      <section>
        <h2 className="mb-3 text-base font-semibold">As tuas explicações</h2>
        {notes.length === 0 ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { icon: "camera" as const, t: "1. Foto", d: "Quadro, caderno, livro ou slide." },
              { icon: "sparkles" as const, t: "2. Explicação", d: "Passo a passo, com exercícios parecidos." },
              { icon: "cards" as const, t: "3. Revisão", d: "Cartões e datas direto para a tua agenda." },
            ].map((s) => (
              <div key={s.t} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-aurora-50 text-eletrico">
                  <Icon name={s.icon} size={18} />
                </span>
                <p className="mt-3 text-sm font-semibold">{s.t}</p>
                <p className="mt-1 text-sm text-slate-500">{s.d}</p>
              </div>
            ))}
          </div>
        ) : (
          <ul className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {notes.map((n) => {
              const subject = n.subject_id ? subjectMap.get(n.subject_id) : undefined;
              return (
                <li key={n.id}>
                  <Link href={preview ? "/dashboard/kamba" : `/dashboard/kamba/${n.id}`} className="group flex h-full flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(11,27,63,0.08)]">
                    <p className="font-semibold group-hover:text-eletrico">{n.title}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                      {subject && (
                        <span className="inline-flex items-center gap-1">
                          <SubjectDot color={subject.color} /> {subject.name} ·
                        </span>
                      )}
                      {dateFmt.format(new Date(n.created_at))} · {n.cards} cartões
                    </p>
                    {n.shared && (
                      <span className="mt-3 inline-flex w-fit items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <Icon name="share" size={11} /> Partilhada com a turma
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
