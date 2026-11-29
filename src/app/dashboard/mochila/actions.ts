"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MOCHILA, cleanDisplayName, fileTypeFor, formatBytes, storageSlug } from "@/lib/mochila/files";
import { removeObjects, signedUrl } from "@/lib/mochila/storage";

/*
 * Mochila: o servidor reserva cada envio (limite de espaço, tipo e tamanho), o browser envia
 * o ficheiro para o caminho reservado e depois o servidor confirma (tamanho real lido do Storage).
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });
const NOT_AUTHED = fail("Precisas de ter sessão iniciada. No modo de pré-visualização nada é gravado.");
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

async function authed() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: suspension } = await supabase.rpc("my_suspension");
  if (typeof suspension === "string") return null;
  return { supabase, userId: data.user.id };
}

/** Espaço usado (inclui reservas recentes ainda por enviar). */
async function usedBytes(ctx: NonNullable<Awaited<ReturnType<typeof authed>>>) {
  const { data } = await ctx.supabase.from("materials").select("size_bytes").limit(5000);
  return (data ?? []).reduce((sum, m) => sum + Number(m.size_bytes ?? 0), 0);
}

export async function prepareUpload(input: { name: string; size: number; subjectId?: string | null }): Promise<Result<{ id: string; path: string; mime: string }>> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;

  const name = cleanDisplayName(input.name);
  const type = fileTypeFor(name);
  if (!name || !type) return fail("Tipo de ficheiro não aceite. Usa PDF, imagens, Word, PowerPoint, Excel ou texto.");
  const size = Math.floor(Number(input.size));
  if (!Number.isFinite(size) || size < 1) return fail("O ficheiro está vazio.");
  if (size > MOCHILA.maxFileBytes) return fail(`O ficheiro tem ${formatBytes(size)}. O máximo é ${formatBytes(MOCHILA.maxFileBytes)}.`);
  const subjectId = input.subjectId ? (isUuid(input.subjectId) ? input.subjectId : undefined) : null;
  if (subjectId === undefined) return fail("Disciplina inválida.");

  // Reservas antigas que nunca chegaram a ser enviadas libertam o espaço.
  const stale = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  await ctx.supabase.from("materials").delete().eq("uploaded", false).lt("created_at", stale);

  const used = await usedBytes(ctx);
  if (used + size > MOCHILA.quotaBytes) {
    return fail(`A tua Mochila está cheia (${formatBytes(used)} de ${formatBytes(MOCHILA.quotaBytes)}). Apaga ficheiros que já não precisas.`);
  }

  const path = `${ctx.userId}/${crypto.randomUUID()}-${storageSlug(name)}`;
  const { data, error } = await ctx.supabase
    .from("materials")
    .insert({ user_id: ctx.userId, subject_id: subjectId, name, storage_path: path, mime_type: type.mime, size_bytes: size })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[AULORA mochila] reservar:", error?.message);
    return fail("Não foi possível preparar o envio. Tenta novamente.");
  }
  return { ok: true, id: data.id as string, path, mime: type.mime };
}

export async function confirmUpload(id: string): Promise<Result> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(id)) return fail("Pedido inválido.");
  const { error } = await ctx.supabase.rpc("mochila_confirm", { p_id: id });
  if (error) {
    await dropReservation(ctx, id);
    return fail("O ficheiro não chegou a ser guardado. Tenta novamente.");
  }
  refresh();
  return { ok: true };
}

/** Cancela uma reserva cujo envio falhou. */
export async function cancelUpload(id: string): Promise<Result> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (isUuid(id)) await dropReservation(ctx, id);
  return { ok: true };
}

/** Apaga uma reserva por enviar e o ficheiro, se chegou a ser enviado em parte. */
async function dropReservation(ctx: NonNullable<Awaited<ReturnType<typeof authed>>>, id: string) {
  const { data } = await ctx.supabase.from("materials").select("storage_path").eq("id", id).eq("uploaded", false).maybeSingle();
  if (!data) return;
  await removeObjects([data.storage_path as string]);
  await ctx.supabase.from("materials").delete().eq("id", id).eq("uploaded", false);
}

export async function updateMaterial(input: { id: string; name: string; subjectId: string | null; notes?: string }): Promise<Result> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(input.id)) return fail("Pedido inválido.");
  const name = cleanDisplayName(input.name);
  if (!name) return fail("Indica um nome.");
  const subjectId = input.subjectId ? (isUuid(input.subjectId) ? input.subjectId : undefined) : null;
  if (subjectId === undefined) return fail("Disciplina inválida.");
  const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null;
  const { data, error } = await ctx.supabase.from("materials").update({ name, subject_id: subjectId, notes }).eq("id", input.id).select("id");
  if (error || !data?.length) return fail("Não foi possível guardar.");
  refresh();
  return { ok: true };
}

export async function deleteMaterial(id: string): Promise<Result> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(id)) return fail("Pedido inválido.");
  const { data: m } = await ctx.supabase.from("materials").select("storage_path").eq("id", id).maybeSingle();
  if (!m) return fail("Este ficheiro já não existe.");
  if (!(await removeObjects([m.storage_path as string]))) return fail("Não foi possível apagar o ficheiro.");
  await ctx.supabase.from("materials").delete().eq("id", id);
  refresh();
  return { ok: true };
}

/** Link temporário (2 minutos) para abrir ou descarregar. */
export async function materialUrl(id: string, download = false): Promise<Result<{ url: string }>> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(id)) return fail("Pedido inválido.");
  const { data: m } = await ctx.supabase.from("materials").select("storage_path, name").eq("id", id).eq("uploaded", true).maybeSingle();
  if (!m) return fail("Este ficheiro já não existe.");
  const url = await signedUrl(m.storage_path as string, { download: download ? (m.name as string) : undefined });
  return url ? { ok: true, url } : fail("Não foi possível abrir o ficheiro.");
}
