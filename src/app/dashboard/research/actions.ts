"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { COVER_FIELDS, DEFAULT_SECTIONS, PLAN_FIELDS, type CoverField, type ProjectKind } from "@/lib/research/structure";

/*
 * AULORA Research — gravações. Tudo passa pelo RLS (SQL 17): cada estudante só mexe nas suas
 * linhas, e um capítulo / ligação / fonte só aponta para dados do próprio estudante.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });
const NOT_AUTHED = fail("Precisas de ter sessão iniciada. No modo de pré-visualização nada é gravado.");
const SETUP = fail("O Research ainda não está preparado na base de dados (falta executar o SQL 17).");
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const missing = (code?: string) => code === "42P01" || code === "PGRST205";
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const KINDS: ProjectKind[] = ["trabalho", "tfc", "artigo", "relatorio", "monografia"];
const STYLES = ["abnt", "apa"] as const;
const STATUSES = ["ideia", "em_curso", "revisao", "concluido"] as const;

async function authed() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: suspension } = await supabase.rpc("my_suspension");
  if (typeof suspension === "string") return null;
  return { supabase, userId: data.user.id };
}

function dbFail(error: { code?: string; message: string }, generic: string) {
  if (missing(error.code)) return SETUP;
  if (/research_limit/.test(error.message)) return fail("Chegaste ao limite permitido. Apaga o que já não usas.");
  return fail(generic);
}

/* ---------------- trabalhos ---------------- */

export async function createResearchProject(input: { title: string; kind: string; subjectId?: string | null; style?: string }): Promise<Result<{ id: string }>> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const title = txt(input.title, 200);
  if (!title) return fail("Dá um título ao trabalho.");
  const kind = KINDS.find((k) => k === input.kind) ?? "trabalho";
  const style = STYLES.find((s) => s === input.style) ?? "abnt";
  const subjectId = input.subjectId ? (isUuid(input.subjectId) ? input.subjectId : undefined) : null;
  if (subjectId === undefined) return fail("Disciplina inválida.");

  const { data, error } = await ctx.supabase
    .from("research_projects")
    .insert({ user_id: ctx.userId, title, kind, citation_style: style, subject_id: subjectId })
    .select("id")
    .single();
  if (error) return dbFail(error, "Não foi possível criar o trabalho.");
  const id = data.id as string;
  await ctx.supabase.from("research_sections").insert(DEFAULT_SECTIONS[kind].map((t, i) => ({ project_id: id, user_id: ctx.userId, title: t, position: i })));
  refresh();
  return { ok: true, id };
}

export type ProjectPatch = {
  title?: string;
  subjectId?: string | null;
  style?: string;
  status?: string;
  dueDate?: string | null;
} & Partial<Record<(typeof PLAN_FIELDS)[number]["key"] | CoverField, string>>;

export async function updateResearchProject(id: string, patch: ProjectPatch): Promise<Result> {
  if (!isUuid(id)) return fail("Trabalho inválido.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) {
    const t = txt(patch.title, 200);
    if (!t) return fail("O título não pode ficar vazio.");
    row.title = t;
  }
  for (const f of [...PLAN_FIELDS, ...COVER_FIELDS]) if (patch[f.key] !== undefined) row[f.key] = txt(patch[f.key], f.max) || null;
  if (patch.style !== undefined) {
    const s = STYLES.find((x) => x === patch.style);
    if (!s) return fail("Norma de citação inválida.");
    row.citation_style = s;
  }
  if (patch.status !== undefined) {
    const s = STATUSES.find((x) => x === patch.status);
    if (!s) return fail("Estado inválido.");
    row.status = s;
  }
  if (patch.subjectId !== undefined) {
    if (patch.subjectId && !isUuid(patch.subjectId)) return fail("Disciplina inválida.");
    row.subject_id = patch.subjectId || null;
  }
  if (patch.dueDate !== undefined) {
    if (patch.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate)) return fail("Data inválida.");
    row.due_date = patch.dueDate || null;
  }
  const { data, error } = await ctx.supabase.from("research_projects").update(row).eq("id", id).select("id").maybeSingle();
  if (error) return dbFail(error, "Não foi possível guardar.");
  if (!data) return fail("Trabalho não encontrado.");
  return { ok: true };
}

export async function deleteResearchProject(id: string): Promise<Result> {
  if (!isUuid(id)) return fail("Trabalho inválido.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const { error } = await ctx.supabase.from("research_projects").delete().eq("id", id);
  if (error) return dbFail(error, "Não foi possível apagar o trabalho.");
  refresh();
  return { ok: true };
}

/* ---------------- capítulos ---------------- */

export async function saveSection(id: string, patch: { title?: string; content?: string }): Promise<Result<{ savedAt: string }>> {
  if (!isUuid(id)) return fail("Capítulo inválido.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const savedAt = new Date().toISOString();
  const row: Record<string, unknown> = { updated_at: savedAt };
  if (patch.title !== undefined) {
    const t = txt(patch.title, 150);
    if (!t) return fail("O capítulo precisa de um título.");
    row.title = t;
  }
  if (patch.content !== undefined) {
    if (typeof patch.content !== "string" || patch.content.length > 200_000) return fail("O capítulo é demasiado longo (máx. 200 mil caracteres).");
    row.content = patch.content;
  }
  const { data, error } = await ctx.supabase.from("research_sections").update(row).eq("id", id).select("project_id").maybeSingle();
  if (error) return dbFail(error, "Não foi possível guardar o capítulo.");
  if (!data) return fail("Capítulo não encontrado.");
  await ctx.supabase.from("research_projects").update({ updated_at: savedAt }).eq("id", data.project_id as string);
  return { ok: true, savedAt };
}

export async function addSection(projectId: string, title: string): Promise<Result<{ id: string }>> {
  if (!isUuid(projectId)) return fail("Trabalho inválido.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const t = txt(title, 150) || "Novo capítulo";
  const { data: last } = await ctx.supabase.from("research_sections").select("position").eq("project_id", projectId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await ctx.supabase
    .from("research_sections")
    .insert({ project_id: projectId, user_id: ctx.userId, title: t, position: Math.min(1000, ((last?.position as number | undefined) ?? -1) + 1) })
    .select("id")
    .single();
  if (error) return dbFail(error, "Não foi possível adicionar o capítulo.");
  refresh();
  return { ok: true, id: data.id as string };
}

export async function deleteSection(id: string): Promise<Result> {
  if (!isUuid(id)) return fail("Capítulo inválido.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const { error } = await ctx.supabase.from("research_sections").delete().eq("id", id);
  if (error) return dbFail(error, "Não foi possível apagar o capítulo.");
  refresh();
  return { ok: true };
}

/** Nova ordem dos capítulos (lista de ids). */
export async function reorderSections(projectId: string, ids: string[]): Promise<Result> {
  if (!isUuid(projectId) || !Array.isArray(ids) || ids.length > 40 || !ids.every(isUuid)) return fail("Ordem inválida.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  for (const [i, id] of ids.entries()) {
    const { error } = await ctx.supabase.from("research_sections").update({ position: i }).eq("id", id).eq("project_id", projectId);
    if (error) return dbFail(error, "Não foi possível reordenar.");
  }
  refresh();
  return { ok: true };
}

/* ---------------- fontes ---------------- */

export type SourceInput = {
  id?: string | null;
  type: string;
  title: string;
  authors: { family: string; given?: string }[];
  year?: number | string | null;
  publisher?: string;
  city?: string;
  edition?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
  accessed?: string;
  institution?: string;
  degree?: string;
  number?: string;
  notes?: string;
  materialId?: string | null;
};

const TYPES = ["livro", "artigo", "tese", "website", "relatorio"] as const;

export async function saveSource(input: SourceInput, linkToProject?: string | null): Promise<Result<{ id: string }>> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const type = TYPES.find((t) => t === input.type);
  const title = txt(input.title, 500);
  if (!type) return fail("Tipo de fonte inválido.");
  if (!title) return fail("Indica o título da fonte.");
  const authors = (Array.isArray(input.authors) ? input.authors : [])
    .slice(0, 30)
    .map((a) => ({ family: txt(a?.family, 150), given: txt(a?.given, 150) }))
    .filter((a) => a.family)
    .map((a) => (a.given ? a : { family: a.family }));
  const yearRaw = input.year === "" || input.year === null || input.year === undefined ? null : Number(input.year);
  if (yearRaw !== null && (!Number.isInteger(yearRaw) || yearRaw < 1400 || yearRaw > 2100)) return fail("Ano inválido.");
  const url = txt(input.url, 1000);
  if (url && !/^https?:\/\//i.test(url)) return fail("O endereço tem de começar por http:// ou https://.");
  const accessed = txt(input.accessed, 10);
  if (accessed && !/^\d{4}-\d{2}-\d{2}$/.test(accessed)) return fail("Data de consulta inválida.");
  const degree = input.degree ? (["licenciatura", "mestrado", "doutoramento"].includes(input.degree) ? input.degree : undefined) : null;
  if (degree === undefined) return fail("Grau inválido.");
  const materialId = input.materialId ? (isUuid(input.materialId) ? input.materialId : undefined) : null;
  if (materialId === undefined) return fail("Material inválido.");

  const row = {
    type,
    title,
    authors,
    year: yearRaw,
    publisher: txt(input.publisher, 300) || null,
    city: txt(input.city, 150) || null,
    edition: txt(input.edition, 50) || null,
    journal: txt(input.journal, 300) || null,
    volume: txt(input.volume, 30) || null,
    issue: txt(input.issue, 30) || null,
    pages: txt(input.pages, 30) || null,
    doi: txt(input.doi, 200) || null,
    url: url || null,
    accessed: accessed || null,
    institution: txt(input.institution, 300) || null,
    degree,
    number: txt(input.number, 50) || null,
    notes: txt(input.notes, 3000) || null,
    material_id: materialId,
  };

  let id = input.id ?? null;
  if (id) {
    if (!isUuid(id)) return fail("Fonte inválida.");
    const { data, error } = await ctx.supabase.from("research_sources").update(row).eq("id", id).select("id").maybeSingle();
    if (error) return dbFail(error, "Não foi possível guardar a fonte.");
    if (!data) return fail("Fonte não encontrada.");
  } else {
    const { data, error } = await ctx.supabase.from("research_sources").insert({ ...row, user_id: ctx.userId }).select("id").single();
    if (error) return dbFail(error, "Não foi possível guardar a fonte.");
    id = data.id as string;
  }
  if (linkToProject) {
    const res = await linkSource(linkToProject, id, true);
    if (!res.ok) return res;
  }
  refresh();
  return { ok: true, id };
}

export async function deleteSource(id: string): Promise<Result> {
  if (!isUuid(id)) return fail("Fonte inválida.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const { error } = await ctx.supabase.from("research_sources").delete().eq("id", id);
  if (error) return dbFail(error, "Não foi possível apagar a fonte.");
  refresh();
  return { ok: true };
}

/** Liga (ou desliga) uma fonte a um trabalho. A ordem de ligação é a ordem IEEE. */
export async function linkSource(projectId: string, sourceId: string, link: boolean): Promise<Result> {
  if (!isUuid(projectId) || !isUuid(sourceId)) return fail("Dados inválidos.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!link) {
    const { error } = await ctx.supabase.from("research_project_sources").delete().eq("project_id", projectId).eq("source_id", sourceId);
    if (error) return dbFail(error, "Não foi possível retirar a fonte.");
  } else {
    const { count } = await ctx.supabase.from("research_project_sources").select("source_id", { count: "exact", head: true }).eq("project_id", projectId);
    const { error } = await ctx.supabase
      .from("research_project_sources")
      .upsert({ project_id: projectId, source_id: sourceId, user_id: ctx.userId, position: count ?? 0 }, { onConflict: "project_id,source_id", ignoreDuplicates: true });
    if (error) return dbFail(error, "Não foi possível associar a fonte.");
  }
  refresh();
  return { ok: true };
}
