import OpenAI from "openai";
import { createClient } from "@/lib/supabase/server";
import { AI_REASONING_EFFORT, getAiProviders, type AiProvider } from "@/lib/ai/config";
import { aiClient, aiQuotaExceeded, logProviderError, logAiRequest } from "@/lib/ai/providers";
import { createThinkFilter } from "@/lib/ai/think-filter";
import { isSuspended } from "@/lib/admin/student";
import { getAppSettings } from "@/lib/settings";
import { KAMBA_CHAT, kambaChatSystem, type KambaNoteContext } from "@/lib/kamba/chat";
import { aiRequest, attemptGuard, orderProviders } from "@/lib/ai/resilience";

/*
 * POST /api/kamba/chat — conversa com o Kamba sobre UMA explicação ("não percebi o passo 3").
 * Resposta em streaming de texto. A pergunta e a resposta ficam guardadas na explicação.
 */

export const maxDuration = 60;

function jsonError(status: number, error: string) {
  return Response.json({ error }, { status });
}

type Turn = { role: "user" | "assistant"; content: string };

async function streamFrom(provider: AiProvider, system: string, turns: Turn[], userId: string, signal: AbortSignal, onText: (t: string) => void) {
  const role = provider.openaiExtras ? ("developer" as const) : ("system" as const);
  const params: OpenAI.Chat.ChatCompletionCreateParamsStreaming = {
    model: provider.model,
    stream: true,
    // Uma só mensagem de sistema (o Gemini ignora as instruções quando há duas).
    messages: [{ role, content: system }, ...turns],
    ...(provider.openaiExtras
      ? { reasoning_effort: AI_REASONING_EFFORT, max_completion_tokens: KAMBA_CHAT.maxOutputTokens, safety_identifier: userId }
      : { max_tokens: KAMBA_CHAT.maxOutputTokens, temperature: 0.5, ...provider.extra }),
  };
  const completion = await aiClient(provider).chat.completions.create(params, { signal });
  const think = createThinkFilter();
  let finish: string | null = null;
  for await (const chunk of completion) {
    const choice = chunk.choices[0];
    if (!choice) continue;
    if (choice.delta?.content) {
      const visible = think.push(choice.delta.content);
      if (visible) onText(visible);
    }
    if (choice.finish_reason) finish = choice.finish_reason;
  }
  const rest = think.flush();
  if (rest) onText(rest);
  return finish;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return jsonError(401, "Precisas de ter sessão iniciada.");
  if (await isSuspended()) return jsonError(403, "A tua conta está suspensa.");

  let body: { noteId?: unknown; message?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError(400, "Pedido inválido.");
  }
  const noteId = typeof body.noteId === "string" && /^[0-9a-f-]{36}$/i.test(body.noteId) ? body.noteId : null;
  const message = typeof body.message === "string" ? body.message.trim().slice(0, KAMBA_CHAT.maxMessageChars) : "";
  if (!noteId || !message) return jsonError(400, "Pedido inválido.");

  // A explicação tem de ser do estudante (o RLS garante: senão não aparece).
  const { data: note } = await supabase
    .from("kamba_notes")
    .select("id, title, explanation, summary, exercises, subjects(name)")
    .eq("id", noteId)
    .maybeSingle();
  if (!note) return jsonError(404, "Explicação não encontrada.");

  const { data: past, count } = await supabase
    .from("kamba_messages")
    .select("role, content", { count: "exact" })
    .eq("note_id", noteId)
    .order("created_at", { ascending: false })
    .limit(KAMBA_CHAT.historyMessages);
  if ((count ?? 0) >= KAMBA_CHAT.maxMessagesPerNote) {
    return jsonError(429, "Esta conversa já vai longa. Tira uma nova foto ou começa uma nova explicação.");
  }

  const providers = getAiProviders((await getAppSettings()).aiChain.text);
  if (!providers.length) return jsonError(503, "O Kamba ainda não está configurado neste servidor.");
  const settings = await getAppSettings();
  if (settings.maintenance.enabled) return jsonError(503, "A AULORA está em manutenção. Tenta daqui a pouco.");
  if (!settings.modules.kamba) return jsonError(503, "O Kamba está temporariamente desligado.");
  if (settings.aiMessagesPerHour === 0) return jsonError(503, "A AULORA AI está temporariamente desligada.");
  if (await aiQuotaExceeded(supabase, auth.user.id, settings.aiMessagesPerHour)) {
    return jsonError(429, "Atingiste o limite de mensagens por hora. Tenta novamente mais tarde.");
  }

  const ctx: KambaNoteContext = {
    title: note.title,
    subject: (note.subjects as { name?: string } | null)?.name ?? null,
    explanation: note.explanation,
    summary: (note.summary ?? []) as string[],
    exercises: (note.exercises ?? []) as { question: string; solution: string }[],
  };
  const system = kambaChatSystem(ctx);
  const turns: Turn[] = [...((past ?? []) as Turn[]).reverse(), { role: "user", content: message }];
  const userId = auth.user.id;

  const { error: saveErr } = await supabase.from("kamba_messages").insert({ note_id: noteId, user_id: userId, role: "user", content: message });
  if (saveErr) return jsonError(503, "A conversa ainda não está disponível. Tenta mais tarde.");

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let answer = "";
      const send = (t: string) => controller.enqueue(encoder.encode(t));
      try {
        const req = aiRequest();
        for (const provider of orderProviders(providers)) {
          const attempt = req.next();
          const guard = attemptGuard(request.signal);
        const t0 = Date.now();
          let sentAny = false;
          try {
            const finish = await streamFrom(provider, system, turns, userId, guard.signal, (t) => {
              guard.touch();
              sentAny = true;
              answer += t;
              send(t);
            });
            if (!sentAny) throw new Error("resposta vazia");
            if (finish === "length") send("\n\n_(Resposta interrompida. Pede-me para continuar.)_");
            guard.clear();
            await logAiRequest(supabase, "kamba_chat", provider, true, Date.now() - t0, undefined, { requestId: req.id, attempt });
            return;
          } catch (error) {
            guard.clear();
            if (request.signal.aborted) return;
            logProviderError(provider, error);
            await logAiRequest(supabase, "kamba_chat", provider, false, Date.now() - t0, error, { requestId: req.id, attempt });
            if (sentAny) {
              send("\n\n⚠ Ligação interrompida. Tenta novamente.");
              return;
            }
          }
        }
        send("⚠ O Kamba está temporariamente indisponível. Tenta novamente daqui a pouco.");
      } finally {
        if (answer.trim()) {
          await supabase.from("kamba_messages").insert({ note_id: noteId, user_id: userId, role: "assistant", content: answer.slice(0, 12000) });
        }
        try {
          controller.close();
        } catch {
          /* o estudante fechou a ligação */
        }
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
