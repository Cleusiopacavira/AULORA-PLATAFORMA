"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/*
 * AULORA Lab — gravações. O código é guardado como TEXTO; o servidor nunca o executa.
 * O RLS (SQL 16) garante que cada estudante só mexe nas suas linhas.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });
const NOT_AUTHED = fail("Precisas de ter sessão iniciada. No modo de pré-visualização nada é gravado.");
const SETUP = fail("O Lab ainda não está preparado na base de dados (falta executar o SQL 16).");
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const missing = (code?: string) => code === "42P01" || code === "PGRST205";

const TECHS = ["web", "javascript", "python", "sql", "logic", "algorithms"] as const;
const STATUSES = ["rascunho", "em_curso", "concluido"] as const;
const MAX_FILE = 60_000;

async function authed() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: suspension } = await supabase.rpc("my_suspension");
  if (typeof suspension === "string") return null;
  return { supabase, userId: data.user.id };
}

/** Marca um exercício como concluído (idempotente). */
export async function markLabDone(item: string): Promise<Result> {
  if (typeof item !== "string" || !/^(prog|logic|algo|sql):[a-z0-9-]{1,60}$/.test(item)) return fail("Exercício inválido.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const { error } = await ctx.supabase.from("lab_progress").upsert({ user_id: ctx.userId, item }, { onConflict: "user_id,item", ignoreDuplicates: true });
  if (error) return missing(error.code) ? SETUP : fail("Não foi possível guardar o progresso.");
  return { ok: true };
}

export type ProjectInput = {
  id?: string | null;
  title: string;
  description?: string | null;
  tech: string;
  status: string;
  subjectId?: string | null;
  files?: Record<string, unknown>;
};

function cleanFiles(raw: Record<string, unknown> | undefined): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const key of ["html", "css", "js", "python", "sql"]) {
    const v = raw?.[key];
    if (v === undefined || v === null) continue;
    if (typeof v !== "string" || v.length > MAX_FILE) return null;
    if (v) out[key] = v;
  }
  return out;
}

export async function saveLabProject(input: ProjectInput): Promise<Result<{ id: string }>> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const title = String(input.title ?? "").trim().slice(0, 120);
  if (!title) return fail("Dá um nome ao projeto.");
  const tech = TECHS.find((t) => t === input.tech);
  const status = STATUSES.find((s) => s === input.status);
  if (!tech || !status) return fail("Dados inválidos.");
  const subjectId = input.subjectId ? (isUuid(input.subjectId) ? input.subjectId : undefined) : null;
  if (subjectId === undefined) return fail("Disciplina inválida.");
  const description = (input.description ?? "").trim().slice(0, 600) || null;
  const files = input.files === undefined ? undefined : cleanFiles(input.files);
  if (files === null) return fail(`Cada ficheiro pode ter no máximo ${MAX_FILE / 1000} mil caracteres.`);

  const row = { title, description, tech, status, subject_id: subjectId, ...(files ? { files } : {}), updated_at: new Date().toISOString() };

  if (input.id) {
    if (!isUuid(input.id)) return fail("Projeto inválido.");
    const { data, error } = await ctx.supabase.from("lab_projects").update(row).eq("id", input.id).select("id").maybeSingle();
    if (error) return missing(error.code) ? SETUP : fail("Não foi possível guardar o projeto.");
    if (!data) return fail("Projeto não encontrado.");
    refresh();
    return { ok: true, id: data.id as string };
  }

  const { data, error } = await ctx.supabase.from("lab_projects").insert({ ...row, user_id: ctx.userId }).select("id").single();
  if (error) {
    if (missing(error.code)) return SETUP;
    if (/lab_project_limit/.test(error.message)) return fail("Chegaste ao limite de 100 projetos. Apaga os que já não usas.");
    return fail("Não foi possível criar o projeto.");
  }
  refresh();
  return { ok: true, id: data.id as string };
}

export async function deleteLabProject(id: string): Promise<Result> {
  if (!isUuid(id)) return fail("Projeto inválido.");
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const { error } = await ctx.supabase.from("lab_projects").delete().eq("id", id);
  if (error) return missing(error.code) ? SETUP : fail("Não foi possível apagar o projeto.");
  refresh();
  return { ok: true };
}
