"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { Card } from "@/components/admin/ui";
import { FormError, Input, Select, Spinner, Textarea, buttonStyles } from "@/components/dashboard/ui";
import { broadcastPush } from "../actions";

const LINKS = [
  ["/dashboard", "Início"],
  ["/dashboard/kamba", "Kamba"],
  ["/dashboard/review", "Revisão"],
  ["/dashboard/planner", "Planner"],
  ["/dashboard/tasks", "Tarefas"],
  ["/dashboard/mochila", "Mochila"],
  ["/dashboard/ai", "AULORA AI"],
  ["/dashboard/notifications", "Notificações"],
] as const;

/** Notificação para todos os estudantes: aparece no sino e chega por push a quem tem notificações ativas. */
export function BroadcastForm({ canSend }: { canSend: boolean }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/dashboard");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setDone("");
    if (!confirming) {
      if (title.trim().length < 3) return setError("Escreve um título com pelo menos 3 caracteres.");
      return setConfirming(true);
    }
    setBusy(true);
    const r = await broadcastPush({ title, body, url });
    setBusy(false);
    setConfirming(false);
    if (!r.ok) return setError(r.error);
    setDone(`Enviada a ${r.recipients ?? 0} estudantes. Chega por push a quem tem notificações ativas no próximo minuto.`);
    setTitle("");
    setBody("");
  }

  return (
    <Card title="Notificação para todos">
      <div className="px-5 pb-5">
        <p className="text-sm text-slate-500">
          Fica no sino de todos os estudantes e chega ao telemóvel de quem tem as notificações ativas. Usa com moderação — no máximo uma a cada 10 minutos.
        </p>
        {!canSend ? (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <Icon name="shield" size={16} /> Só um super admin pode enviar notificações para todos.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-4 grid gap-3 lg:grid-cols-[1fr_1.4fr_auto] lg:items-start">
            <Input value={title} onChange={(e) => { setTitle(e.target.value); setConfirming(false); }} maxLength={120} placeholder="Título (ex.: Novo: o Kamba explica fotos!)" aria-label="Título" />
            <Textarea value={body} onChange={(e) => { setBody(e.target.value); setConfirming(false); }} maxLength={300} rows={1} placeholder="Mensagem curta (opcional)" aria-label="Mensagem" />
            <div className="flex gap-2">
              <div className="w-40">
                <Select value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Abrir ao tocar">
                  {LINKS.map(([href, label]) => (
                    <option key={href} value={href}>
                      Abre: {label}
                    </option>
                  ))}
                </Select>
              </div>
              <button type="submit" disabled={busy} className={confirming ? buttonStyles.danger : buttonStyles.primary}>
                {busy ? <Spinner /> : <Icon name="send" size={15} />} {confirming ? "Confirmar envio" : "Enviar"}
              </button>
            </div>
          </form>
        )}
        {confirming && !busy && <p className="mt-2 text-sm text-red-700">Vai para todos os estudantes. Carrega em “Confirmar envio” para continuar.</p>}
        <div className="mt-2">
          <FormError>{error}</FormError>
        </div>
        {done && (
          <p role="status" className="mt-2 flex items-center gap-2 text-sm text-emerald-700">
            <Icon name="check" size={15} /> {done}
          </p>
        )}
      </div>
    </Card>
  );
}
