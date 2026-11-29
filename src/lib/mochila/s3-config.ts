/*
 * Configuração do armazenamento externo da Mochila (qualquer serviço compatível com S3).
 * Lida das variáveis de ambiente. Usada pelo servidor e pelo next.config.ts (CSP).
 *
 *   Backblaze B2:  S3_ENDPOINT=s3.us-west-004.backblazeb2.com  (a região sai do endereço)
 *   Cloudflare R2: S3_ENDPOINT=<conta>.r2.cloudflarestorage.com (região "auto")
 *   + S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY (e S3_REGION, se for outro serviço)
 */

export type S3Config = {
  host: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

type Env = Record<string, string | undefined>;

const HOST_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const BUCKET_RE = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;

/** Só o nome do servidor (sem https://, caminho ou porta). Recusa IPs e localhost. */
export function s3Host(env: Env): string | null {
  const raw = (env.S3_ENDPOINT ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (raw) return HOST_RE.test(raw) ? raw : null;
  const account = (env.R2_ACCOUNT_ID ?? "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/.test(account) ? `${account}.r2.cloudflarestorage.com` : null;
}

export function readS3Config(env: Env): S3Config | null {
  const host = s3Host(env);
  const bucket = (env.S3_BUCKET ?? env.R2_BUCKET ?? "").trim();
  const accessKeyId = (env.S3_ACCESS_KEY_ID ?? env.R2_ACCESS_KEY_ID ?? "").trim();
  const secretAccessKey = (env.S3_SECRET_ACCESS_KEY ?? env.R2_SECRET_ACCESS_KEY ?? "").trim();
  if (!host || !BUCKET_RE.test(bucket) || !accessKeyId || !secretAccessKey) return null;
  const region =
    (env.S3_REGION ?? "").trim() ||
    /^s3\.([a-z0-9-]+)\.backblazeb2\.com$/.exec(host)?.[1] ||
    (host.endsWith(".r2.cloudflarestorage.com") ? "auto" : "us-east-1");
  return { host, region, bucket, accessKeyId, secretAccessKey };
}
