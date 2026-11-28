"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { BrandMark } from "@/components/ui/Logo";
import { Markdown } from "@/components/dashboard/Markdown";
import { looksLikePlan } from "@/lib/ai/plan";
import { AddToPlanner } from "./AddToPlanner";

type Turn = { role: "user" | "assistant"; content: string };

const STORAGE_KEY = "aulora-ai-conversa";
const MAX_CHARS = 6000;

const SUGGESTIONS = [
  { icon: "calendar" as const, text: "Cria-me um plano de estudo para esta semana" },
  { icon: "tasks" as const, text: "Que tarefas devo fazer primeiro?" },
  { icon: "chart" as const, text: "Como estão as minhas notas e onde devo melhorar?" },
  { icon: "book" as const, text: "Explica-me derivadas com um exemplo simples" },
];

export function AiChat({ firstName, preview }: { firstName: string; preview: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const restored = useRef(false);

  // Conversa guardada só neste separador (sessionStorage), nunca no servidor.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restauro único a partir do armazenamento do browser
      if (saved) setTurns(JSON.parse(saved));
    } catch {}
    restored.current = true;
  }, []);

  useEffect(() => {
    if (!restored.current || streaming) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(turns.slice(-40)));
    } catch {}
  }, [turns, streaming]);

  useEffect(() => {
    // Durante a resposta, scroll instantâneo (o suave, repetido a cada frame, engasga o browser).
    endRef.current?.scrollIntoView({ behavior: streaming ? "auto" : "smooth", block: "end" });
  }, [turns, streaming]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || streaming) return;

    setError("");
    setInput("");
    const history: Turn[] = [...turns, { role: "user", content }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Não foi possível obter resposta. Tenta novamente.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let answer = "";
      // Atualiza o ecrã no máximo uma vez por frame (o texto pode chegar centenas de vezes por segundo).
      let frame = 0;
      const flush = () => {
        frame = 0;
        setTurns([...history, { role: "assistant", content: answer }]);
      };
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          answer += decoder.decode(value, { stream: true });
          if (!frame) frame = requestAnimationFrame(flush);
        }
      } finally {
        if (frame) cancelAnimationFrame(frame);
        flush();
      }
      if (!answer.trim()) throw new Error("A resposta veio vazia. Tenta novamente.");
    } catch (err) {
      if (controller.signal.aborted) {
        // Parado pelo estudante: mantém o que já chegou.
        setTurns((t) => (t[t.length - 1]?.content ? t : t.slice(0, -1)));
      } else {
        setTurns(history.slice(0, -1));
        setInput(content);
        setError(err instanceof Error ? err.message : "Ocorreu um erro. Tenta novamente.");
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  }

  function newConversation() {
    abortRef.current?.abort();
    setTurns([]);
    setError("");
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {}
    inputRef.current?.focus();
  }

  const empty = turns.length === 0;

  return (
    <div className="-mx-5 -my-5 flex min-h-[calc(100dvh-8.5rem)] flex-col md:-mx-10 md:-my-10 md:min-h-[calc(100dvh-5.5rem)]">
      {/* Barra */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-3 md:px-10">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-noite">
            <BrandMark tone="dark" className="h-4 w-auto" />
          </span>
          <div>
            <h1 className="text-base font-semibold leading-tight">AULORA AI</h1>
            <p className="text-xs text-slate-500">Conhece as tuas disciplinas, notas, tarefas e agenda</p>
          </div>
        </div>
        {!empty && (
          <button
            type="button"
            onClick={newConversation}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-600 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50 hover:text-noite"
          >
            <Icon name="plus" size={15} /> Nova conversa
          </button>
        )}
      </div>

      {/* Mensagens */}
      <div className="flex-1 overflow-y-auto px-5 py-8 md:px-10" aria-live="polite">
        <div className="mx-auto max-w-3xl">
          {empty ? (
            <div className="flex flex-col items-center pt-6 text-center md:pt-12">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-noite">
                <BrandMark tone="dark" className="h-7 w-auto" />
              </span>
              <h2 className="mt-5 text-2xl font-semibold tracking-tight">Olá, {firstName}. Em que te posso ajudar?</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
                Pergunta sobre matéria, pede um plano de estudo ou ajuda para organizar os teus prazos. Uso os
                dados que tens na AULORA para te dar respostas à tua medida.
              </p>

              {preview && (
                <p className="mt-6 max-w-md rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  No modo de pré-visualização a AULORA AI não responde: entra com uma conta real para conversar.
                </p>
              )}

              <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.text}
                    type="button"
                    onClick={() => send(s.text)}
                    disabled={streaming}
                    className="flex items-start gap-3 rounded-2xl bg-white p-4 text-left text-sm ring-1 ring-slate-200 transition hover:ring-eletrico disabled:opacity-60"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-aurora-50 text-eletrico">
                      <Icon name={s.icon} size={16} />
                    </span>
                    <span className="pt-1.5 font-medium text-noite">{s.text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {turns.map((turn, i) =>
                turn.role === "user" ? (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-noite px-4 py-3 text-[15px] leading-7 text-white">
                      {turn.content}
                    </div>
                  </div>
                ) : (
                  <div key={i} className="flex gap-3">
                    <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-noite">
                      <BrandMark tone="dark" className="h-3.5 w-auto" />
                    </span>
                    <div className="min-w-0 flex-1 pt-1 text-[15px] leading-7 text-slate-700">
                      {turn.content ? (
                        <>
                          <Markdown text={turn.content} />
                          {!preview && !(streaming && i === turns.length - 1) && looksLikePlan(turn.content) && (
                            <AddToPlanner text={turn.content} />
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 py-2" aria-label="A pensar">
                          {[0, 1, 2].map((d) => (
                            <span
                              key={d}
                              className="h-2 w-2 animate-bounce rounded-full bg-slate-300"
                              style={{ animationDelay: `${d * 150}ms` }}
                            />
                          ))}
                        </span>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Caixa de texto */}
      <div className="sticky bottom-0 border-t border-slate-200 bg-nevoa/90 px-5 pb-5 pt-3 backdrop-blur md:px-10">
        <form onSubmit={onSubmit} className="mx-auto max-w-3xl">
          {error && (
            <p role="alert" className="mb-2 flex items-center gap-2 rounded-xl bg-red-50 px-3.5 py-2 text-sm text-red-700">
              <Icon name="alert" size={16} className="shrink-0" />
              {error}
            </p>
          )}
          <div className="flex items-end gap-2 rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-eletrico">
            <label htmlFor="ai-input" className="sr-only">
              Mensagem para a AULORA AI
            </label>
            <textarea
              id="ai-input"
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, MAX_CHARS))}
              onKeyDown={onKeyDown}
              placeholder="Escreve a tua pergunta…"
              className="max-h-48 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] leading-6 text-noite outline-none [field-sizing:content] placeholder:text-slate-400"
            />
            {streaming ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                aria-label="Parar resposta"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-noite text-white transition hover:bg-noite-800"
              >
                <span className="h-3 w-3 rounded-sm bg-white" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Enviar"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-eletrico text-white transition hover:bg-eletrico-escuro disabled:bg-slate-200 disabled:text-slate-400"
              >
                <Icon name="arrowRight" size={18} className="-rotate-90" />
              </button>
            )}
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-400">
            A AULORA AI pode cometer erros. Confirma informação importante. Enter envia · Shift+Enter muda de linha.
          </p>
        </form>
      </div>
    </div>
  );
}
