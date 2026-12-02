"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { completeOnboarding } from "./actions";
import { EDUCATION_LEVELS } from "./constants";
import { SUBJECT_COLORS } from "@/lib/academic/constants";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { Field, FormError, Input, Select, Spinner, buttonStyles } from "@/components/dashboard/ui";

const MAX_SUBJECTS = 20;

export function OnboardingFlow({
  firstName,
  preview,
  initialInstitution,
  existingSubjects,
  institutions,
  subjectSuggestions,
}: {
  institutions: readonly string[];
  subjectSuggestions: readonly string[];
  firstName: string;
  preview: boolean;
  initialInstitution: string;
  existingSubjects: string[];
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [institution, setInstitution] = useState(initialInstitution);
  const [course, setCourse] = useState("");
  const [level, setLevel] = useState<string>("Licenciatura");
  const [year, setYear] = useState("");
  const [subjects, setSubjects] = useState<string[]>(existingSubjects);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const has = (name: string) => subjects.some((s) => s.toLocaleLowerCase("pt") === name.trim().toLocaleLowerCase("pt"));

  function addSubject(raw: string) {
    const name = raw.trim().replace(/\s+/g, " ").slice(0, 80);
    if (name.length < 2 || has(name) || subjects.length >= MAX_SUBJECTS) return;
    setSubjects((list) => [...list, name]);
    setDraft("");
    setError("");
  }

  function onDraftKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addSubject(draft);
    }
  }

  function next(e: FormEvent) {
    e.preventDefault();
    if (institution.trim().length < 2) {
      setError("Indica a tua instituição de ensino.");
      return;
    }
    setError("");
    setStep(2);
  }

  async function finish(e: FormEvent) {
    e.preventDefault();
    const all = draft.trim() ? [...subjects, draft] : subjects;
    if (all.filter((s) => s.trim().length >= 2).length === 0) {
      setError("Adiciona pelo menos uma disciplina.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const r = await completeOnboarding({ institution, course, level, year, subjects: all });
      if (!r.ok) {
        setError(r.error);
        setSaving(false);
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Sem ligação ao servidor. Tenta novamente.");
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center bg-nevoa px-5 py-10 md:py-16">
      <Logo />

      <div className="animate-scale-in mt-8 w-full max-w-xl rounded-3xl bg-white p-6 shadow-[0_20px_60px_rgba(11,27,63,0.08)] ring-1 ring-slate-200/80 md:p-9">
        {/* Progresso */}
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="uppercase tracking-[0.14em] text-eletrico">Passo {step} de 2</span>
          <span className="text-slate-400">{step === 1 ? "Onde estudas" : "As tuas disciplinas"}</span>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-nevoa" aria-hidden>
          <div className="h-1.5 rounded-full bg-eletrico transition-all duration-500" style={{ width: step === 1 ? "50%" : "100%" }} />
        </div>

        {preview && (
          <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Modo de pré-visualização: nada é gravado.</p>
        )}

        {step === 1 ? (
          <form onSubmit={next} className="animate-fade-up mt-7" noValidate>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Bem-vindo, {firstName}!</h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Vamos preparar a tua AULORA em menos de um minuto. Primeiro, conta-nos onde estudas.
            </p>

            <div className="mt-7 space-y-4">
              <FormError>{error}</FormError>
              <Field label="Instituição de ensino" htmlFor="ob-institution">
                <Input
                  id="ob-institution"
                  list="ob-institutions"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="Ex.: Universidade Agostinho Neto"
                  maxLength={160}
                  autoComplete="organization"
                  autoFocus
                />
                <datalist id="ob-institutions">
                  {institutions.map((i) => (
                    <option key={i} value={i} />
                  ))}
                </datalist>
              </Field>
              <Field label="Curso (opcional)" htmlFor="ob-course">
                <Input id="ob-course" value={course} onChange={(e) => setCourse(e.target.value)} placeholder="Ex.: Engenharia Informática" maxLength={120} />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Nível" htmlFor="ob-level">
                  <Select id="ob-level" value={level} onChange={(e) => setLevel(e.target.value)}>
                    {EDUCATION_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Ano (opcional)" htmlFor="ob-year">
                  <Select id="ob-year" value={year} onChange={(e) => setYear(e.target.value)}>
                    <option value="">—</option>
                    {[1, 2, 3, 4, 5, 6].map((y) => (
                      <option key={y} value={y}>
                        {y}.º ano
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>

            <button type="submit" className={`${buttonStyles.primary} mt-8 h-12 w-full`}>
              Continuar <Icon name="arrowRight" size={16} />
            </button>
          </form>
        ) : (
          <form onSubmit={finish} className="animate-fade-up mt-7" noValidate>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Que disciplinas tens este semestre?</h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              A AULORA AI usa-as para te ajudar a planear o estudo. Podes mudar tudo mais tarde em Disciplinas.
            </p>

            <div className="mt-7 space-y-4">
              <FormError>{error}</FormError>
              <div>
                <label htmlFor="ob-subject" className="mb-1.5 block text-sm font-medium text-noite">
                  Adicionar disciplina
                </label>
                <div className="flex gap-2">
                  <Input
                    id="ob-subject"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={onDraftKey}
                    placeholder="Escreve e carrega Enter"
                    maxLength={80}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => addSubject(draft)}
                    disabled={draft.trim().length < 2 || subjects.length >= MAX_SUBJECTS}
                    className={`${buttonStyles.secondary} h-11 shrink-0`}
                    aria-label="Adicionar disciplina"
                  >
                    <Icon name="plus" size={16} />
                  </button>
                </div>
              </div>

              {/* Disciplinas escolhidas */}
              {subjects.length > 0 ? (
                <ul className="flex flex-wrap gap-2" aria-label="Disciplinas escolhidas">
                  {subjects.map((s, i) => (
                    <li key={s} className="animate-scale-in inline-flex items-center gap-2 rounded-full bg-white py-1.5 pl-3 pr-1.5 text-sm font-medium ring-1 ring-slate-200">
                      <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: SUBJECT_COLORS[i % SUBJECT_COLORS.length] }} />
                      {s}
                      <button
                        type="button"
                        onClick={() => setSubjects((list) => list.filter((x) => x !== s))}
                        aria-label={`Remover ${s}`}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-nevoa hover:text-noite"
                      >
                        <Icon name="plus" size={14} className="rotate-45" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center text-sm text-slate-400">Ainda sem disciplinas.</p>
              )}

              {/* Sugestões */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Sugestões</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {subjectSuggestions.filter((s) => !has(s)).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => addSubject(s)}
                      className="inline-flex items-center gap-1 rounded-full bg-nevoa px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-aurora-50 hover:text-eletrico"
                    >
                      <Icon name="plus" size={12} /> {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-8 flex gap-3">
              <button type="button" onClick={() => { setError(""); setStep(1); }} className={`${buttonStyles.secondary} h-12`}>
                <Icon name="chevronLeft" size={16} /> Voltar
              </button>
              <button type="submit" disabled={saving} className={`${buttonStyles.primary} h-12 flex-1`}>
                {saving ? <Spinner /> : <Icon name="check" size={16} />} Concluir e entrar
              </button>
            </div>
          </form>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-slate-400">Os teus dados são privados e só tu os vês.</p>
    </main>
  );
}
