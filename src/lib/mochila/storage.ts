import "server-only";
import { createClient } from "@/lib/supabase/server";
import { MOCHILA } from "./files";
import { presignUrl } from "./sigv4";
import { readS3Config, type S3Config } from "./s3-config";

/*
 * Adaptador de armazenamento da Mochila (lado do servidor).
 *   - "s3": serviço compatível com S3 (Backblaze B2, Cloudflare R2…), quando as variáveis S3_* existem.
 *   - "supabase": Supabase Storage (bucket privado "mochila"), caso contrário.
 * Cada ficheiro guarda o seu backend, por isso os antigos continuam a abrir depois de mudar.
 * As chaves ficam só no servidor; o browser só recebe links assinados que expiram.
 */

export type Backend = "supabase" | "s3";

/** Configuração do armazenamento externo (Backblaze B2, Cloudflare R2…), ou null. */
export function externalConfig(): S3Config | null {
  return readS3Config(process.env);
}

/** Onde vão os ficheiros novos. */
export function activeBackend(): Backend {
  return externalConfig() ? "s3" : "supabase";
}

function s3Url(cfg: S3Config, method: "GET" | "PUT" | "HEAD" | "DELETE", key: string, expiresIn: number, extra: Pick<Parameters<typeof presignUrl>[0], "headers" | "query"> = {}) {
  return presignUrl({
    method,
    host: cfg.host,
    path: `/${cfg.bucket}/${key}`,
    region: cfg.region,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    expiresIn,
    ...extra,
  });
}

/** Link de envio direto do browser para o armazenamento externo. O tamanho e o tipo ficam presos à assinatura. */
export function s3UploadUrl(key: string, mime: string, size: number): { url: string; headers: Record<string, string> } | null {
  const cfg = externalConfig();
  if (!cfg) return null;
  const headers = { "Content-Length": String(size), "Content-Type": mime };
  return { url: s3Url(cfg, "PUT", key, 600, { headers }), headers: { "Content-Type": mime } };
}

/** Confirma que o ficheiro existe com o tamanho esperado. */
export async function s3Exists(key: string, size: number): Promise<boolean> {
  const cfg = externalConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(s3Url(cfg, "HEAD", key, 60), { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return res.ok && Number(res.headers.get("content-length")) === size;
  } catch {
    return false;
  }
}

const contentDisposition = (name: string) =>
  `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'")}"; filename*=UTF-8''${encodeURIComponent(name)}`;

/** Link temporário para abrir ou descarregar um ficheiro. */
export async function signedUrl(backend: Backend, path: string, opts: { download?: string; expiresIn?: number } = {}): Promise<string | null> {
  const expiresIn = opts.expiresIn ?? 120;
  if (backend === "s3") {
    const cfg = externalConfig();
    if (!cfg) return null;
    return s3Url(cfg, "GET", path, expiresIn, opts.download ? { query: { "response-content-disposition": contentDisposition(opts.download) } } : {});
  }
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(MOCHILA.bucket)
    .createSignedUrl(path, expiresIn, opts.download ? { download: opts.download } : undefined);
  return error ? null : data.signedUrl;
}

/** Vários links de uma vez (miniaturas de imagens). */
export async function signedUrls(items: { backend: Backend; path: string }[], expiresIn = 3600): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const cfg = externalConfig();
  for (const it of items) if (it.backend === "s3" && cfg) out.set(it.path, s3Url(cfg, "GET", it.path, expiresIn));
  const sbPaths = items.filter((i) => i.backend === "supabase").map((i) => i.path);
  if (sbPaths.length) {
    const supabase = await createClient();
    const { data } = await supabase.storage.from(MOCHILA.bucket).createSignedUrls(sbPaths, expiresIn);
    for (const item of data ?? []) if (item.path && item.signedUrl && !item.error) out.set(item.path, item.signedUrl);
  }
  return out;
}

export async function removeObject(backend: Backend, path: string): Promise<boolean> {
  if (backend === "s3") {
    const cfg = externalConfig();
    if (!cfg) return false;
    try {
      const res = await fetch(s3Url(cfg, "DELETE", path, 60), { method: "DELETE", cache: "no-store", signal: AbortSignal.timeout(10_000) });
      return res.ok || res.status === 404;
    } catch {
      return false;
    }
  }
  const supabase = await createClient();
  const { error } = await supabase.storage.from(MOCHILA.bucket).remove([path]);
  return !error;
}
