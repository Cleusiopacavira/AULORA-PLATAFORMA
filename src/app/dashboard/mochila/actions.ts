"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MOCHILA, cleanDisplayName, fileTypeFor, formatBytes, storageSlug } from "@/lib/mochila/files";
import { getAppSettings } from "@/lib/settings";
import { activeBackend, s3Exists, s3UploadUrl, removeObject, signedUrl, type Backend } from "@/lib/mochila/storage";

/*
 * Mochila: o servidor reserva cada envio (limite de espaço, tipo e tamanho), o browser envia
 * o ficheiro para o caminho reservado e depois o servidor confirma (tamanho real lido do Storage).
 */

type MaterialRow = { id: string; name: string; storage_path: string; size_bytes: number; uploaded: boolean; storage_backend?: Backend };
const backendOf = (m: MaterialRow): Backend => (m.storage_backend === "s3" ? "s3" : "supabase");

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

export async function prepareUpload(input: { name: string; size: number; subjectId?: string | null }): Promise<
  Result<{ id: string; path: string; mime: string; upload: { url: string; headers: Record<string, string> } | null }>
> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  const settings = await getAppSettings();
  if (!settings.modules.mochila) return fail("A Mochila está temporariamente desligada.");
  const quotaBytes = settings.limits.mochilaQuotaMb * 1024 * 1024;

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
  const { data: old } = await ctx.supabase.from("materials").select("id").eq("uploaded", false).lt("created_at", stale).limit(20);
  for (const o of old ?? []) await dropReservation(ctx, o.id as string);

  const used = await usedBytes(ctx);
  if (used + size > quotaBytes) {
    return fail(`A tua Mochila está cheia (${formatBytes(used)} de ${formatBytes(quotaBytes)}). Apaga ficheiros que já não precisas.`);
  }

  const path = `${ctx.userId}/${crypto.randomUUID()}-${storageSlug(name)}`;
  const backend = activeBackend();
  const { data, error } = await ctx.supabase
    .from("materials")
    .insert({
      user_id: ctx.userId,
      subject_id: subjectId,
      name,
      storage_path: path,
      mime_type: type.mime,
      size_bytes: size,
      // Coluna do SQL 11; só se envia quando o armazenamento externo está ativo.
      ...(backend === "s3" ? { storage_backend: "s3" } : {}),
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[AULORA mochila] reservar:", error?.message);
    return fail("Não foi possível preparar o envio. Tenta novamente.");
  }
  // Externo (B2/R2): link de envio direto, com tamanho e tipo presos à assinatura. Supabase: o browser usa o SDK.
  const upload = backend === "s3" ? s3UploadUrl(path, type.mime, size) : null;
  return { ok: true, id: data.id as string, path, mime: type.mime, upload };
}

export async function confirmUpload(id: string): Promise<Result> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(id)) return fail("Pedido inválido.");
  const { data: m } = await ctx.supabase.from("materials").select("*").eq("id", id).eq("uploaded", false).maybeSingle<MaterialRow>();
  if (!m) return fail("Pedido inválido.");
  let confirmed: boolean;
  if (backendOf(m) === "s3") {
    confirmed = (await s3Exists(m.storage_path, Number(m.size_bytes))) && !(await ctx.supabase.rpc("mochila_mark_uploaded", { p_id: id })).error;
  } else {
    confirmed = !(await ctx.supabase.rpc("mochila_confirm", { p_id: id })).error;
  }
  if (!confirmed) {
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
  const { data } = await ctx.supabase.from("materials").select("*").eq("id", id).eq("uploaded", false).maybeSingle<MaterialRow>();
  if (!data) return;
  await removeObject(backendOf(data), data.storage_path);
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
  const { data: m } = await ctx.supabase.from("materials").select("*").eq("id", id).maybeSingle<MaterialRow>();
  if (!m) return fail("Este ficheiro já não existe.");
  if (!(await removeObject(backendOf(m), m.storage_path))) return fail("Não foi possível apagar o ficheiro.");
  await ctx.supabase.from("materials").delete().eq("id", id);
  refresh();
  return { ok: true };
}

/** Link temporário (2 minutos) para abrir ou descarregar. */
export async function materialUrl(id: string, download = false): Promise<Result<{ url: string }>> {
  const ctx = await authed();
  if (!ctx) return NOT_AUTHED;
  if (!isUuid(id)) return fail("Pedido inválido.");
  const { data: m } = await ctx.supabase.from("materials").select("*").eq("id", id).eq("uploaded", true).maybeSingle<MaterialRow>();
  if (!m) return fail("Este ficheiro já não existe.");
  const url = await signedUrl(backendOf(m), m.storage_path, { download: download ? m.name : undefined });
  return url ? { ok: true, url } : fail("Não foi possível abrir o ficheiro.");
}
