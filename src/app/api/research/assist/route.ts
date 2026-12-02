import { aiGuard, jsonError, streamAiResponse } from "@/lib/ai/stream";
import { getResearchProject, getSources } from "@/lib/research/queries";
import { MODES, buildResearchPrompt } from "@/lib/research/prompts";

/*
 * POST /api/research/assist — Research AI (o MESMO motor da AULORA AI).
 *
 * Escreve e revê o trabalho do estudante segundo as especificações do docente e a norma
 * escolhida (ABNT ou APA). Regras que nunca mudam: não inventa fontes, citações, autores,
 * dados, estatísticas nem resultados — só cita as fontes registadas pelo estudante e marca
 * com [FONTE NECESSÁRIA] / [INSERIR …] o que falta. Os prompts estão em lib/research/prompts.
 */

export const maxDuration = 120;

export async function POST(request: Request) {
  let body: { projectId?: unknown; mode?: unknown; sectionId?: unknown; question?: unknown; content?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError(400, "Pedido inválido.");
  }
  const mode = MODES.find((m) => m === body.mode);
  const projectId = typeof body.projectId === "string" ? body.projectId : "";
  if (!mode || !projectId) return jsonError(400, "Pedido inválido.");

  const ctx = await aiGuard("research");
  if ("error" in ctx) return ctx.error;

  // O trabalho tem de ser do estudante (o RLS garante: senão não aparece).
  const data = await getResearchProject(projectId);
  if (!data) return jsonError(404, "Trabalho não encontrado.");
  const { sources } = await getSources();
  const used = data.sourceIds.map((id) => sources.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s);

  const prompt = buildResearchPrompt({
    mode,
    project: data.project,
    sections: data.sections,
    sources: used,
    sectionId: typeof body.sectionId === "string" ? body.sectionId : undefined,
    // O texto mais recente do capítulo pode vir do editor (ainda por gravar).
    content: typeof body.content === "string" ? body.content.slice(0, 60000) : undefined,
    question: typeof body.question === "string" ? body.question.slice(0, 1500) : "",
  });
  if ("error" in prompt) return jsonError(400, prompt.error);

  return streamAiResponse({
    ctx,
    route: "research",
    system: prompt.system,
    turns: [{ role: "user", content: prompt.user }],
    maxTokens: prompt.maxTokens,
    signal: request.signal,
  });
}
