import "server-only";
import { createClient } from "@/lib/supabase/server";
import { MOCHILA } from "./files";

/*
 * Adaptador de armazenamento da Mochila (lado do servidor). É o único sítio que fala com o
 * Supabase Storage: para mudar de fornecedor (ex.: Cloudflare R2/S3), muda-se só este ficheiro
 * e o upload-client.ts. Usa sempre a sessão do estudante (as políticas do Storage aplicam-se).
 */

/** Link temporário para abrir ou descarregar um ficheiro. */
export async function signedUrl(path: string, opts: { download?: string; expiresIn?: number } = {}): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(MOCHILA.bucket)
    .createSignedUrl(path, opts.expiresIn ?? 120, opts.download ? { download: opts.download } : undefined);
  return error ? null : data.signedUrl;
}

/** Vários links de uma vez (miniaturas de imagens). */
export async function signedUrls(paths: string[], expiresIn = 3600): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!paths.length) return out;
  const supabase = await createClient();
  const { data } = await supabase.storage.from(MOCHILA.bucket).createSignedUrls(paths, expiresIn);
  for (const item of data ?? []) if (item.path && item.signedUrl && !item.error) out.set(item.path, item.signedUrl);
  return out;
}

export async function removeObjects(paths: string[]): Promise<boolean> {
  if (!paths.length) return true;
  const supabase = await createClient();
  const { error } = await supabase.storage.from(MOCHILA.bucket).remove(paths);
  return !error;
}
