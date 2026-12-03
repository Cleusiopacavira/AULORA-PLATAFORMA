import "server-only";
import OpenAI from "openai";
import { AI_REASONING_EFFORT, getAiProviders, type AiProvider } from "@/lib/ai/config";
import { aiClient, aiQuotaExceeded, logAiRequest, logProviderError, type AiRoute } from "@/lib/ai/providers";
import { createThinkFilter } from "@/lib/ai/think-filter";
import { isSuspended } from "@/lib/admin/student";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import { aiRequest, attemptGuard, orderProviders } from "@/lib/ai/resilience";

/*
 * Pedido de texto em streaming ao MESMO motor da AULORA AI (mesma cadeia de fornecedores,
 * mesmo limite por hora, mesmo registo no painel de admin). Usado pelo Lab e pelo Research.
 */

export type Turn = { role: "user" | "assistant"; content: string };

export function jsonError(status: number, error: string) {
  return Response.json({ error }, { status });
}

/** Verifica sessão, suspensão, manutenção, AI ligada e limite por hora. Devolve um erro ou o contexto. */
export async function aiGuard(module?: "lab" | "research") {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: jsonError(401, "Precisas de ter sessão iniciada.") } as const;
  const [suspended, settings] = await Promise.all([isSuspended(), getAppSettings()]);
  if (suspended) return { error: jsonError(403, "A tua conta está suspensa.") } as const;
  if (settings.maintenance.enabled) return { error: jsonError(503, "A AULORA está em manutenção. Tenta daqui a pouco.") } as const;
  if (!settings.modules.ai || settings.aiMessagesPerHour === 0) return { error: jsonError(503, "A AULORA AI está temporariamente desligada.") } as const;
  if (module && !settings.modules[module]) return { error: jsonError(503, `O AULORA ${module === "lab" ? "Lab" : "Research"} está temporariamente desligado.`) } as const;
  const providers = getAiProviders(settings.aiChain.text);
  if (!providers.length) return { error: jsonError(503, "A AULORA AI ainda não está configurada neste servidor.") } as const;
  if (await aiQuotaExceeded(supabase, auth.user.id, settings.aiMessagesPerHour)) {
    return { error: jsonError(429, "Atingiste o limite de mensagens por hora. Tenta novamente mais tarde.") } as const;
  }
  return { supabase, userId: auth.user.id, providers } as const;
}

async function streamFrom(provider: AiProvider, system: string, turns: Turn[], maxTokens: number, userId: string, signal: AbortSignal, onText: (t: string) => void) {
  const role = provider.openaiExtras ? ("developer" as const) : ("system" as const);
  const params: OpenAI.Chat.ChatCompletionCreateParamsStreaming = {
    model: provider.model,
    stream: true,
    // Uma só mensagem de sistema (o Gemini ignora as instruções quando há duas).
    messages: [{ role, content: system }, ...turns],
    ...(provider.openaiExtras
      ? { reasoning_effort: AI_REASONING_EFFORT, max_completion_tokens: maxTokens, safety_identifier: userId }
      : { max_tokens: maxTokens, temperature: 0.4, ...provider.extra }),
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

/** Resposta em streaming de texto simples; passa ao fornecedor seguinte se um falhar antes de responder. */
export function streamAiResponse(opts: {
  ctx: Extract<Awaited<ReturnType<typeof aiGuard>>, { providers: unknown }>;
  route: AiRoute;
  system: string;
  turns: Turn[];
  maxTokens: number;
  signal: AbortSignal;
}): Response {
  const { ctx, route, system, turns, maxTokens, signal } = opts;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (t: string) => controller.enqueue(encoder.encode(t));
      try {
        const req = aiRequest();
        for (const provider of orderProviders(ctx.providers)) {
          const attempt = req.next();
          const guard = attemptGuard(signal);
          const t0 = Date.now();
          let sentAny = false;
          try {
            const finish = await streamFrom(provider, system, turns, maxTokens, ctx.userId, guard.signal, (t) => {
              guard.touch();
              sentAny = true;
              send(t);
            });
            if (!sentAny) throw new Error("resposta vazia");
            if (finish === "length") send("\n\n_(Resposta interrompida. Pede para continuar.)_");
            guard.clear();
            await logAiRequest(ctx.supabase, route, provider, true, Date.now() - t0, undefined, { requestId: req.id, attempt });
            return;
          } catch (error) {
            guard.clear();
            if (signal.aborted) return;
            logProviderError(provider, error);
            await logAiRequest(ctx.supabase, route, provider, false, Date.now() - t0, error, { requestId: req.id, attempt });
            if (sentAny) {
              send("\n\n⚠ Ligação interrompida. Tenta novamente.");
              return;
            }
          }
        }
        send("⚠ A AULORA AI está temporariamente indisponível. Tenta novamente daqui a pouco.");
      } finally {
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
