import OpenAI from "openai";
import { createClient } from "@/lib/supabase/server";
import { buildAcademicContext } from "@/lib/ai/context";
import { AI_LIMITS, AI_REASONING_EFFORT, AI_SYSTEM_PROMPT, getAiProviders, type AiProvider } from "@/lib/ai/config";
import { adaptMessages, aiClient, aiQuotaExceeded, logProviderError, logAiRequest } from "@/lib/ai/providers";
import { createThinkFilter } from "@/lib/ai/think-filter";
import { isSuspended } from "@/lib/admin/student";
import { getAppSettings } from "@/lib/settings";
import { ensureConversation, saveMessage } from "@/lib/ai/history";
import { aiRequest, attemptGuard, orderProviders } from "@/lib/ai/resilience";

/*
 * POST /api/ai/chat — conversa com a AULORA AI, resposta em streaming de texto simples.
 * Usa o primeiro fornecedor configurado que responder (Groq, Gemini, OpenRouter, OpenAI).
 * As chaves ficam só no servidor; o browser nunca as vê.
 */

type ChatTurn = { role: "user" | "assistant"; content: string };

function jsonError(status: number, error: string) {
  return Response.json({ error }, { status });
}

function parseMessages(body: unknown): ChatTurn[] | null {
  if (!body || typeof body !== "object" || !Array.isArray((body as { messages?: unknown }).messages)) return null;
  const raw = (body as { messages: unknown[] }).messages;
  const turns: ChatTurn[] = [];
  for (const m of raw) {
    if (!m || typeof m !== "object") return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const text = content.trim();
    if (!text) continue;
    turns.push({ role, content: text.slice(0, AI_LIMITS.maxMessageChars) });
  }
  // Só as últimas mensagens; a conversa tem de começar e acabar no estudante.
  let recent = turns.slice(-AI_LIMITS.historyMessages);
  while (recent.length && recent[0].role !== "user") recent = recent.slice(1);
  if (!recent.length || recent[recent.length - 1].role !== "user") return null;
  return recent;
}

/** Faz o pedido a um fornecedor e envia o texto à medida que chega. Devolve o finish_reason. */
async function streamFrom(
  provider: AiProvider,
  history: ChatTurn[],
  context: string,
  userId: string,
  signal: AbortSignal,
  onText: (text: string) => void
): Promise<string | null> {
  const client = aiClient(provider);

  const role = provider.openaiExtras ? ("developer" as const) : ("system" as const);
  const params: OpenAI.Chat.ChatCompletionCreateParamsStreaming = {
    model: provider.model,
    stream: true,
    messages: adaptMessages(provider, [
      { role, content: AI_SYSTEM_PROMPT },
      ...history,
      { role, content: `Contexto académico atual do estudante (dados da AULORA, só para consulta):\n\n${context}` },
    ]),
    ...(provider.openaiExtras
      ? {
          reasoning_effort: AI_REASONING_EFFORT,
          max_completion_tokens: AI_LIMITS.maxOutputTokens,
          prompt_cache_key: "aulora-ai-v1",
          safety_identifier: userId,
        }
      : { max_tokens: AI_LIMITS.maxOutputTokens, temperature: 0.6, ...provider.extra }),
  };

  const completion = await client.chat.completions.create(params, { signal });
  // Nunca mostra ao estudante o raciocínio interno que algum modelo envie dentro de <think>.
  const think = createThinkFilter();
  let finishReason: string | null = null;
  for await (const chunk of completion) {
    const choice = chunk.choices[0];
    if (!choice) continue;
    if (choice.delta?.content) {
      const visible = think.push(choice.delta.content);
      if (visible) onText(visible);
    }
    if (choice.finish_reason) finishReason = choice.finish_reason;
  }
  const rest = think.flush();
  if (rest) onText(rest);
  return finishReason;
}

export async function POST(request: Request) {
  // 1) Sessão validada no servidor
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return jsonError(401, "Precisas de ter sessão iniciada para usar a AULORA AI.");
  }
  // Verificações em paralelo (cada ida à base de dados custa tempo antes da 1.ª palavra).
  const [suspended, body, settings] = await Promise.all([isSuspended(), request.json().catch(() => null), getAppSettings()]);
  if (suspended) return jsonError(403, "A tua conta está suspensa.");

  // 2) Pedido válido
  if (body === null) return jsonError(400, "Pedido inválido.");
  const history = parseMessages(body);
  if (!history) return jsonError(400, "Pedido inválido.");

  // 3) Pelo menos um fornecedor configurado
  const providers = getAiProviders(settings.aiChain.text);
  if (!providers.length) {
    console.error("[AULORA AI] Nenhuma chave configurada (GROQ_API_KEY, GEMINI_API_KEY, OPENROUTER_API_KEY ou OPENAI_API_KEY).");
    return jsonError(503, "A AULORA AI ainda não está configurada neste servidor.");
  }

  // Limite por hora definido no painel de admin (0 = AI desligada).
  if (settings.maintenance.enabled) return jsonError(503, "A AULORA está em manutenção. Tenta daqui a pouco.");
  if (!settings.modules.ai) return jsonError(503, "A AULORA AI está temporariamente desligada.");
  if (settings.aiMessagesPerHour === 0) return jsonError(503, "A AULORA AI está temporariamente desligada.");
  const metaName = auth.user.user_metadata?.full_name;
  const displayName = typeof metaName === "string" && metaName.trim() ? metaName.trim() : "Estudante";
  const userId = auth.user.id;
  const question = history[history.length - 1].content;

  // Contexto académico + conversa onde gravar (o histórico é opcional: se falhar, a conversa continua).
  const requestedId = (body as { conversationId?: unknown }).conversationId;
  // O limite por hora e o contexto académico em paralelo; a conversa só se grava se o limite permitir.
  const [overQuota, context] = await Promise.all([aiQuotaExceeded(supabase, userId, settings.aiMessagesPerHour), buildAcademicContext(displayName)]);
  if (overQuota) return jsonError(429, "Atingiste o limite de mensagens por hora. Tenta novamente mais tarde.");
  const conversationId = await ensureConversation(supabase, userId, requestedId, question).then(async (id) => {
    if (id) await saveMessage(supabase, userId, id, "user", question);
    return id;
  });

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let answer = ""; // só o texto do modelo (sem avisos), para o histórico
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      try {
        const req = aiRequest();
        for (const provider of orderProviders(providers)) {
          const attempt = req.next();
          const guard = attemptGuard(request.signal);
        const t0 = Date.now();
          let sentAny = false;
          try {
            const finishReason = await streamFrom(provider, history, context, userId, guard.signal, (t) => {
              guard.touch();
              sentAny = true;
              answer += t;
              send(t);
            });
            if (!sentAny) throw new Error("resposta vazia");
            if (finishReason === "content_filter") {
              send("\n\nNão consigo ajudar com este pedido. Tenta reformular a pergunta.");
            } else if (finishReason === "length") {
              send("\n\n_(Resposta interrompida por ser demasiado longa. Pede-me para continuar.)_");
            }
            guard.clear();
            await logAiRequest(supabase, "chat", provider, true, Date.now() - t0, undefined, { requestId: req.id, attempt });
            return;
          } catch (error) {
            guard.clear();
            if (request.signal.aborted) return; // O estudante parou a resposta.
            logProviderError(provider, error);
            await logAiRequest(supabase, "chat", provider, false, Date.now() - t0, error, { requestId: req.id, attempt });
            if (sentAny) {
              send("\n\n⚠ Ligação interrompida. Tenta novamente.");
              return;
            }
            // Nada enviado ainda: tenta o fornecedor seguinte.
          }
        }
        send("⚠ A AULORA AI está temporariamente indisponível. Tenta novamente daqui a pouco.");
      } finally {
        // Grava antes de fechar: em serverless a função pode parar logo a seguir à resposta terminar.
        if (conversationId && answer.trim()) await saveMessage(supabase, userId, conversationId, "assistant", answer);
        try {
          controller.close();
        } catch {
          // O estudante já fechou a ligação.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...(conversationId ? { "X-Conversation-Id": conversationId } : {}),
    },
  });
}
