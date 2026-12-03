"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { Markdown } from "@/components/dashboard/Markdown";
import { KAMBA_CHAT, KAMBA_QUICK } from "@/lib/kamba/chat";

export type KambaChatMessage = { id: string; role: "user" | "assistant"; content: string };

export function KambaChat({ noteId, initial, available }: { noteId: string; initial: KambaChatMessage[]; available: boolean }) {
  const [messages, setMessages] = useState<KambaChatMessage[]>(initial);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Acompanha a resposta enquanto chega (só se o estudante estiver no fim da conversa).
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 160;
    if (nearBottom) endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  useEffect(() => () => abort.current?.abort(), []);

  async function send(text: string) {
    const message = text.trim().slice(0, KAMBA_CHAT.maxMessageChars);
    if (!message || busy) return;
    setError("");
    setDraft("");
    setBusy(true);
    const replyId = `a-${Date.now()}`;
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content: message }, { id: replyId, role: "assistant", content: "" }]);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await fetch("/api/kamba/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId, message }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "O Kamba não conseguiu responder.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      // Junta pedaços e atualiza no máximo ~20 vezes por segundo (não bloqueia o browser).
      let last = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        const now = performance.now();
        if (now - last > 50) {
          last = now;
          const snapshot = acc;
          setMessages((m) => m.map((x) => (x.id === replyId ? { ...x, content: snapshot } : x)));
        }
      }
      acc += decoder.decode();
      setMessages((m) => m.map((x) => (x.id === replyId ? { ...x, content: acc } : x)));
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setError((e as Error).message || "Sem ligação ao servidor.");
        setMessages((m) => m.filter((x) => !(x.id === replyId && !x.content)));
      }
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(draft);
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send(draft);
    }
  }

  return (
    <section className="rounded-3xl bg-white ring-1 ring-slate-200/80">
      <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 md:px-6">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-noite text-eletrico-claro">
          <Icon name="message" size={17} />
        </span>
        <div>
          <h2 className="text-base font-semibold">Pergunta ao Kamba</h2>
          <p className="text-xs text-slate-500">Sobre esta matéria: um passo que não percebeste, outro exemplo, um teste rápido…</p>
        </div>
      </div>

      {!available ? (
        <p className="px-6 py-6 text-sm text-slate-500">A conversa ainda está a ser preparada. Volta mais tarde.</p>
      ) : (
        <>
          <div ref={listRef} className="max-h-[28rem] space-y-4 overflow-y-auto px-5 py-5 md:px-6" aria-live="polite">
            {messages.length === 0 && (
              <p className="text-sm text-slate-400">Ainda não perguntaste nada. Experimenta um dos atalhos abaixo.</p>
            )}
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-noite px-4 py-2.5 text-sm text-white">
                  {m.content}
                </div>
              ) : (
                <div key={m.id} className="max-w-[92%] text-[15px] leading-7 [&_p]:my-1.5">
                  {m.content ? (
                    <Markdown text={m.content} />
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm text-slate-400">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
                    </span>
                  )}
                </div>
              )
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-slate-100 px-5 pb-5 pt-3 md:px-6">
            <div className="-mx-1 flex gap-1.5 relative overflow-x-auto px-1 pb-3">
              {KAMBA_QUICK.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  disabled={busy}
                  onClick={() => void send(q.text)}
                  className="shrink-0 rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200 transition hover:bg-nevoa hover:text-noite disabled:opacity-50"
                >
                  {q.label}
                </button>
              ))}
            </div>
            {error && (
              <p role="alert" className="mb-2 text-sm text-red-600">
                {error}
              </p>
            )}
            <form onSubmit={onSubmit} className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKey}
                rows={1}
                maxLength={KAMBA_CHAT.maxMessageChars}
                placeholder="Ex.: não percebi porque é que v = eˣ…"
                aria-label="Mensagem para o Kamba"
                className="max-h-36 min-h-11 flex-1 resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-noite outline-none transition placeholder:text-slate-400 focus:border-eletrico focus:ring-4 focus:ring-eletrico/15"
              />
              {busy ? (
                <button type="button" onClick={() => abort.current?.abort()} aria-label="Parar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-noite transition hover:bg-slate-200">
                  <span className="h-3 w-3 rounded-sm bg-noite" />
                </button>
              ) : (
                <button type="submit" disabled={!draft.trim()} aria-label="Enviar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-eletrico text-white transition hover:bg-eletrico-escuro disabled:opacity-40">
                  <Icon name="send" size={17} />
                </button>
              )}
            </form>
          </div>
        </>
      )}
    </section>
  );
}
