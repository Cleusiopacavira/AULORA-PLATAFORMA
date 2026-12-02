"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Card } from "@/components/admin/ui";
import { FormError, Spinner, Textarea, buttonStyles } from "@/components/dashboard/ui";
import { AI_PROVIDER_IDS, AI_PROVIDER_LABEL, MODEL_RE, type AiProviderId, type ChainEntry, type Limits } from "@/lib/platform-config";
import { saveConfig } from "../actions";

type Keys = Record<AiProviderId, boolean>;

function ChainEditor({
  title,
  hint,
  value,
  onChange,
  keys,
  defaults,
  custom,
  disabled,
  allowGroq = true,
}: {
  title: string;
  hint: string;
  value: ChainEntry[];
  onChange: (v: ChainEntry[]) => void;
  keys: Keys;
  defaults: ChainEntry[];
  custom: boolean;
  disabled: boolean;
  allowGroq?: boolean;
}) {
  const set = (i: number, patch: Partial<ChainEntry>) => onChange(value.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const providers = AI_PROVIDER_IDS.filter((p) => allowGroq || p !== "groq");

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-xs text-slate-500">{hint}</p>
        </div>
        <span className="text-xs text-slate-400">{custom ? "Personalizada" : "Ordem do código"}</span>
      </div>
      <ol className="mt-3 space-y-2">
        {value.map((e, i) => {
          const bad = !MODEL_RE.test(e.model);
          return (
            <li key={i} className={`flex flex-wrap items-center gap-2 rounded-xl p-2.5 ring-1 ring-inset ${e.enabled ? "ring-slate-200" : "bg-slate-50 ring-slate-200/60"}`}>
              <span className="w-5 text-center text-xs font-semibold text-slate-400">{i + 1}</span>
              <select
                value={e.provider}
                disabled={disabled}
                onChange={(ev) => set(i, { provider: ev.target.value as AiProviderId })}
                aria-label="Fornecedor"
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
              >
                {providers.map((p) => (
                  <option key={p} value={p}>
                    {AI_PROVIDER_LABEL[p]}
                    {keys[p] ? "" : " (sem chave)"}
                  </option>
                ))}
              </select>
              <input
                value={e.model}
                disabled={disabled}
                onChange={(ev) => set(i, { model: ev.target.value.trim() })}
                aria-label="Modelo"
                aria-invalid={bad}
                className={`h-9 min-w-48 flex-1 rounded-lg border bg-white px-2.5 font-mono text-xs ${bad ? "border-red-300" : "border-slate-200"}`}
              />
              {!keys[e.provider] && <span className="text-[11px] font-medium text-amber-700">sem chave na Vercel — é saltado</span>}
              <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" checked={e.enabled} disabled={disabled} onChange={(ev) => set(i, { enabled: ev.target.checked })} className="h-4 w-4 accent-eletrico" />
                Ligado
              </label>
              <div className="flex">
                <button type="button" disabled={disabled || i === 0} onClick={() => move(i, -1)} aria-label="Subir" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-nevoa disabled:opacity-30">
                  <Icon name="chevronDown" size={15} className="rotate-180" />
                </button>
                <button type="button" disabled={disabled || i === value.length - 1} onClick={() => move(i, 1)} aria-label="Descer" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-nevoa disabled:opacity-30">
                  <Icon name="chevronDown" size={15} />
                </button>
                <button type="button" disabled={disabled || value.length <= 1} onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remover" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30">
                  <Icon name="trash" size={14} />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex flex-wrap gap-3 text-sm">
        <button
          type="button"
          disabled={disabled || value.length >= 8}
          onClick={() => onChange([...value, { provider: providers[0], model: "", enabled: true }])}
          className="font-medium text-eletrico hover:underline disabled:opacity-40"
        >
          + Acrescentar modelo
        </button>
        <button type="button" disabled={disabled} onClick={() => onChange(defaults)} className="font-medium text-slate-500 hover:underline disabled:opacity-40">
          Repor a ordem do código
        </button>
      </div>
    </div>
  );
}

export function ConfigForm(props: {
  canEdit: boolean;
  keys: Keys;
  textChain: ChainEntry[];
  visionChain: ChainEntry[];
  textIsCustom: boolean;
  visionIsCustom: boolean;
  defaults: { text: ChainEntry[]; vision: ChainEntry[] };
  limits: Limits;
  institutions: string;
  subjects: string;
}) {
  const router = useRouter();
  const [text, setText] = useState(props.textChain);
  const [vision, setVision] = useState(props.visionChain);
  const [quota, setQuota] = useState(String(props.limits.mochilaQuotaMb));
  const [perDay, setPerDay] = useState(String(props.limits.kambaPerDay));
  const [institutions, setInstitutions] = useState(props.institutions);
  const [subjects, setSubjects] = useState(props.subjects);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const disabled = !props.canEdit;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    setBusy(true);
    const same = (a: ChainEntry[], b: ChainEntry[]) => JSON.stringify(a) === JSON.stringify(b);
    const r = await saveConfig({
      // Igual à ordem do código → não guarda personalização (o código continua a mandar).
      textChain: same(text, props.defaults.text) ? null : text,
      visionChain: same(vision, props.defaults.vision) ? null : vision,
      mochilaQuotaMb: Number(quota),
      kambaPerDay: Number(perDay),
      institutions,
      subjects,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {!props.canEdit && (
        <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Icon name="shield" size={16} /> Só um super admin pode alterar a configuração.
        </p>
      )}

      <Card title="Modelos de AI">
        <div className="space-y-6 px-5 pb-5">
          <p className="text-sm text-slate-500">
            A AULORA tenta pela ordem e passa ao seguinte se um falhar. Quando um fornecedor retirar um modelo, troca aqui o nome (vê os erros em Saúde da AI). As chaves continuam só na Vercel.
          </p>
          <ChainEditor title="Texto" hint="Conversa, planos, cartões e conversa do Kamba" value={text} onChange={setText} keys={props.keys} defaults={props.defaults.text} custom={props.textIsCustom} disabled={disabled} />
          <ChainEditor
            title="Fotos (Kamba)"
            hint="Têm de ser modelos que leem imagens (o Groq não lê)"
            value={vision}
            onChange={setVision}
            keys={props.keys}
            defaults={props.defaults.vision}
            custom={props.visionIsCustom}
            disabled={disabled}
            allowGroq={false}
          />
        </div>
      </Card>

      <Card title="Limites">
        <div className="grid gap-5 px-5 pb-5 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Espaço da Mochila por estudante</span>
            <span className="mt-1.5 flex items-center gap-2">
              <input type="number" min={10} max={2000} value={quota} disabled={disabled} onChange={(e) => setQuota(e.target.value)} className="h-10 w-28 rounded-xl border border-slate-200 px-3 text-right text-sm tabular-nums" />
              <span className="text-sm text-slate-500">MB</span>
            </span>
            <span className="mt-1 block text-xs text-slate-500">O plano grátis do Supabase tem 1 GB para todos.</span>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Fotos do Kamba por estudante por dia</span>
            <span className="mt-1.5 flex items-center gap-2">
              <input type="number" min={0} max={500} value={perDay} disabled={disabled} onChange={(e) => setPerDay(e.target.value)} className="h-10 w-28 rounded-xl border border-slate-200 px-3 text-right text-sm tabular-nums" />
              <span className="text-sm text-slate-500">por dia</span>
            </span>
            <span className="mt-1 block text-xs text-slate-500">0 = sem limite (conta só o limite por hora da AI).</span>
          </label>
        </div>
      </Card>

      <Card title="Listas do registo (onboarding)">
        <div className="grid gap-5 px-5 pb-5 lg:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Universidades sugeridas</span>
            <span className="block text-xs text-slate-500">Uma por linha. O estudante pode escrever outra.</span>
            <Textarea value={institutions} disabled={disabled} onChange={(e) => setInstitutions(e.target.value)} rows={10} className="mt-1.5 text-xs" />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Disciplinas sugeridas</span>
            <span className="block text-xs text-slate-500">Uma por linha.</span>
            <Textarea value={subjects} disabled={disabled} onChange={(e) => setSubjects(e.target.value)} rows={10} className="mt-1.5 text-xs" />
          </label>
        </div>
      </Card>

      {props.canEdit && (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-end gap-3 rounded-2xl bg-white/90 px-4 py-3 ring-1 ring-slate-200 backdrop-blur">
          <FormError>{error}</FormError>
          {saved && (
            <span role="status" className="mr-auto inline-flex items-center gap-1.5 text-sm text-emerald-700">
              <Icon name="check" size={16} /> Configuração guardada
            </span>
          )}
          <button type="submit" disabled={busy} className={buttonStyles.primary}>
            {busy && <Spinner />} Guardar configuração
          </button>
        </div>
      )}
    </form>
  );
}
