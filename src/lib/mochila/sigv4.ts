/*
 * Links assinados AWS Signature V4 (query string), usados com o Cloudflare R2 (compatível com S3).
 * Sem dependências: só node:crypto. Só corre no servidor (usa a chave secreta).
 */
import { createHash, createHmac } from "node:crypto";

export type PresignInput = {
  method: "GET" | "PUT" | "HEAD" | "DELETE";
  host: string;
  /** Caminho já com o bucket (estilo path), ex.: "/aulora-mochila/<user>/<ficheiro>". */
  path: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  expiresIn: number;
  date?: Date;
  /** Cabeçalhos que o pedido TEM de levar com estes valores (ex.: content-length, content-type). */
  headers?: Record<string, string>;
  /** Parâmetros extra assinados (ex.: response-content-disposition). */
  query?: Record<string, string>;
  service?: string;
};

/** Codificação RFC 3986 exigida pela AWS. */
export const awsEncode = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const encodePath = (p: string) => p.split("/").map(awsEncode).join("/");
const sha256hex = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data, "utf8").digest();

export function presignUrl(input: PresignInput): string {
  const service = input.service ?? "s3";
  const date = input.date ?? new Date();
  const amzDate = date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); // AAAAMMDDTHHMMSSZ
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${input.region}/${service}/aws4_request`;

  const headers: Record<string, string> = { host: input.host };
  for (const [k, v] of Object.entries(input.headers ?? {})) headers[k.toLowerCase()] = String(v).trim();
  const headerNames = Object.keys(headers).sort();
  const signedHeaders = headerNames.join(";");

  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${input.accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.max(1, Math.min(604_800, Math.floor(input.expiresIn)))),
    "X-Amz-SignedHeaders": signedHeaders,
    ...(input.query ?? {}),
  };
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${awsEncode(k)}=${awsEncode(query[k])}`)
    .join("&");

  const canonicalRequest = [
    input.method,
    encodePath(input.path),
    canonicalQuery,
    headerNames.map((h) => `${h}:${headers[h]}\n`).join(""),
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256hex(canonicalRequest)].join("\n");
  let key = hmac(`AWS4${input.secretAccessKey}`, day);
  key = hmac(key, input.region);
  key = hmac(key, service);
  key = hmac(key, "aws4_request");
  const signature = createHmac("sha256", key).update(stringToSign, "utf8").digest("hex");

  return `https://${input.host}${encodePath(input.path)}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
