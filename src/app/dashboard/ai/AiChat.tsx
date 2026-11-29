"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { BrandMark } from "@/components/ui/Logo";
import { Markdown } from "@/components/dashboard/Markdown";
import { looksLikePlan } from "@/lib/ai/plan";
import { AddToPlanner } from "./AddToPlanner";
import { HistoryPanel, type ConversationItem } from "./HistoryPanel";
import { deleteAiConversation, renameAiConversation } from "./actions";
import { deleteLocal, getLocal, readAll, renameLocal, saveLocal } from "./localHistory";

type Turn = { role: "user" | "assistant"; content: string };

const MAX_CHARS = 6000;

const SUGGESTIONS = [
  { icon: "calendar" as const, text: "Cria-me um plano de estudo para esta semana" },
  { icon: "tasks" as const, text: "Que tarefas devo fazer primeiro?" },
  { icon: "chart" as const, text: "Quando são os meus próximos testes e como me preparo?" },
  { icon: "book" as const, text: "Explica-me derivadas com um exemplo simples" },
];

export function AiChat({
  firstName,
  userId,
  preview,
  historyAvailable,
  initialConversations,
  initialConversation,
  requestedId,
}: {
  firstName: string;
  userId: string;
  preview: boolean;
  historyAvailable: boolean;
  initialConversations: ConversationItem[];
  initialConversation: { id: string; turns: Turn[] } | null;
  /** Conversa pedida no URL (?c=...), para abrir do histórico local. */
  requestedId: string | null;
}) {
  const router = useRouter();
  // Sem as tabelas do histórico no Supabase, as conversas ficam guardadas neste browser.
  const local = !historyAvailable;
  const [conversations, setConversations] = useState(initialConversations);
  const [conversationId, setConversationId] = useState<string | null>(initialConversation?.id ?? null);
  const [turns, setTurns] = useState<Turn[]>(initialConversation?.turns ?? []);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Durante a resposta, scroll instantâneo (o suave, repetido a cada frame, engasga o browser).
    if (turns.length === 0) return; // chat vazio: não mexe no scroll da página
    endRef.current?.scrollIntoView({ behavior: streaming ? "auto" : "smooth", block: "end" });
  }, [turns, streaming]);

  // Histórico local: carrega a lista (e a conversa do URL) depois de montar, porque só existe no browser.
  useEffect(() => {
    if (!local) return;
    const all = readAll(userId);
    /* eslint-disable react-hooks/set-state-in-effect -- leitura única do armazenamento do browser */
    setConversations(all.map(({ id, title, updated_at }) => ({ id, title, updated_at })));
    const wanted = requestedId ? all.find((c) => c.id === requestedId) : null;
    if (wanted) {
      setConversationId(wanted.id);
      setTurns(wanted.turns);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [local, userId, requestedId]);

  /** Grava a conversa neste browser e atualiza a lista. */
  function persistLocal(id: string, all: Turn[]) {
    const saved = saveLocal(userId, id, all);
    if (!saved) return;
    setConversations((list) => [
      { id: saved.id, title: saved.title, updated_at: saved.updated_at },
      ...list.filter((c) => c.id !== saved.id),
    ]);
  }

  // Ao sair da página a meio de uma resposta, cancela o pedido.
  useEffect(() => () => abortRef.current?.abort(), []);

  /** Põe a conversa no topo do histórico (ou acrescenta-a, se for nova). */
  function touchConversation(id: string, firstQuestion: string) {
    setConversations((list) => {
      const existing = list.find((c) => c.id === id);
      const title =
        existing?.title ?? (firstQuestion.split("\n")[0].trim().slice(0, 60) || "Nova conversa");
      return [{ id, title, updated_at: new Date().toISOString() }, ...list.filter((c) => c.id !== id)];
    });
  }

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

    // Histórico local: a conversa ganha um id logo na primeira pergunta.
    let localId = conversationId;
    if (local && !localId) {
      localId = crypto.randomUUID();
      setConversationId(localId);
      window.history.replaceState(null, "", `/dashboard/ai?c=${localId}`);
    }
    let answer = "";
    let toSave: Turn[] | null = null;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, conversationId: local ? null : conversationId }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Não foi possível obter resposta. Tenta novamente.");
      }

      // A conversa ficou gravada no histórico: guarda o id e põe-no no URL (sem recarregar).
      const savedId = res.headers.get("X-Conversation-Id");
      if (savedId) {
        if (savedId !== conversationId) {
          setConversationId(savedId);
          window.history.replaceState(null, "", `/dashboard/ai?c=${savedId}`);
        }
        touchConversation(savedId, history[0].content);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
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
      toSave = [...history, { role: "assistant", content: answer }];
    } catch (err) {
      if (controller.signal.aborted) {
        // Parado pelo estudante: mantém o que já chegou.
        setTurns((t) => (t[t.length - 1]?.content ? t : t.slice(0, -1)));
        toSave = answer.trim() ? [...history, { role: "assistant", content: answer }] : history;
      } else {
        setTurns(history.slice(0, -1));
        setInput(content);
        setError(err instanceof Error ? err.message : "Ocorreu um erro. Tenta novamente.");
      }
    } finally {
      if (local && localId && toSave) persistLocal(localId, toSave);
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
    setConversationId(null);
    setHistoryOpen(false);
    if (local) window.history.replaceState(null, "", "/dashboard/ai");
    else router.push("/dashboard/ai");
    inputRef.current?.focus();
  }

  function openConversation(id: string) {
    setHistoryOpen(false);
    if (id === conversationId) return;
    abortRef.current?.abort();
    if (!local) {
      router.push(`/dashboard/ai?c=${id}`);
      return;
    }
    const conv = getLocal(userId, id);
    if (!conv) {
      setConversations((list) => list.filter((c) => c.id !== id));
      return;
    }
    setError("");
    setConversationId(conv.id);
    setTurns(conv.turns);
    window.history.replaceState(null, "", `/dashboard/ai?c=${conv.id}`);
  }

  async function renameConversation(id: string, title: string) {
    if (!local) return renameAiConversation(id, title);
    return renameLocal(userId, id, title)
      ? ({ ok: true } as const)
      : ({ ok: false, error: "Não foi possível mudar o nome." } as const);
  }

  async function deleteConversation(id: string) {
    if (!local) return deleteAiConversation(id);
    return deleteLocal(userId, id)
      ? ({ ok: true } as const)
      : ({ ok: false, error: "Não foi possível apagar a conversa." } as const);
  }

  function onDeleted(id: string) {
    setConversations((list) => list.filter((c) => c.id !== id));
    if (id === conversationId) newConversation();
  }

  function onRenamed(id: string, title: string) {
    setConversations((list) => list.map((c) => (c.id === id ? { ...c, title } : c)));
  }

  const empty = turns.length === 0;
  const panel = (
    <HistoryPanel
      conversations={conversations}
      currentId={conversationId}
      local={local}
      onNew={newConversation}
      onOpen={openConversation}
      onDeleted={onDeleted}
      onRenamed={onRenamed}
      renameConversation={renameConversation}
      deleteConversation={deleteConversation}
    />
  );

  return (
    <div className="-mx-5 -mt-5 -mb-[calc(6rem+env(safe-area-inset-bottom))] flex min-h-[calc(100dvh-4rem)] pb-[calc(4rem+env(safe-area-inset-bottom))] md:-m-10 md:min-h-[calc(100dvh-4.5rem)] md:pb-0">
      {/* Histórico — coluna fixa em ecrãs grandes */}
      <aside className="sticky top-[4.5rem] hidden h-[calc(100dvh-4.5rem)] w-72 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        {panel}
      </aside>

      {/* Histórico — painel deslizante em ecrãs pequenos */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Histórico de conversas">
          <button
            type="button"
            aria-label="Fechar histórico"
            onClick={() => setHistoryOpen(false)}
            className="animate-fade-in absolute inset-0 bg-tinta/50 backdrop-blur-sm"
          />
          <div className="animate-slide-in-left absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col bg-white shadow-2xl">{panel}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label="Abrir histórico de conversas"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50 hover:text-noite lg:hidden"
            >
              <Icon name="menu" size={18} />
            </button>
            <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-noite sm:flex">
              <BrandMark tone="dark" className="h-4 w-auto" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold leading-tight">
                {conversations.find((c) => c.id === conversationId)?.title ?? "Nova conversa"}
              </h1>
              <p className="truncate text-xs text-slate-500">Conhece as tuas disciplinas, testes, tarefas e agenda</p>
            </div>
          </div>
          {!empty && (
            <button
              type="button"
              onClick={newConversation}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-600 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50 hover:text-noite"
            >
              <Icon name="plus" size={15} /> <span className="hidden sm:inline">Nova conversa</span>
            </button>
          )}
        </div>

        {/* Mensagens */}
        <div className="flex-1 overflow-y-auto px-5 py-8 md:px-8" aria-live="polite">
          <div className="mx-auto max-w-3xl">
            {empty ? (
              <div className="animate-fade-up flex flex-col items-center pt-6 text-center md:pt-12">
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
                  {SUGGESTIONS.map((s, i) => (
                    <button
                      key={s.text}
                      style={{ animationDelay: `${150 + i * 70}ms` }}
                      type="button"
                      onClick={() => send(s.text)}
                      disabled={streaming}
                      className="animate-fade-up flex items-start gap-3 rounded-2xl bg-white p-4 text-left text-sm ring-1 ring-slate-200 transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:ring-eletrico disabled:opacity-60"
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
                    <div key={i} className="animate-fade-up flex justify-end">
                      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-noite px-4 py-3 text-[15px] leading-7 text-white">
                        {turn.content}
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="animate-fade-up flex gap-3">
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
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] border-t border-slate-200 bg-nevoa/90 px-5 pb-4 pt-3 backdrop-blur md:bottom-0 md:px-8 md:pb-5">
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
    </div>
  );
}
