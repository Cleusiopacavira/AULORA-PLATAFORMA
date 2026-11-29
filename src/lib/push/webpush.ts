/*
 * Web Push sem dependências: cifra a mensagem (RFC 8291, aes128gcm) e assina o pedido
 * com VAPID (RFC 8292). Só corre no servidor (usa node:crypto e a chave privada VAPID).
 */
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from "node:crypto";

export type PushSubscriptionKeys = { endpoint: string; p256dh: string; auth: string };
export type VapidKeys = { publicKey: string; privateKey: string; subject: string };
export type PushResult = { ok: boolean; status: number; gone: boolean };

/** Serviços de push aceites (o mesmo filtro que a base de dados aplica). */
const PUSH_HOST = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com)$/;

export function isAllowedEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && !url.username && PUSH_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

export const b64url = (buf: Buffer | Uint8Array) => Buffer.from(buf).toString("base64url");
export const fromB64url = (s: string) => Buffer.from(s, "base64url");

const hmac = (key: Buffer, data: Buffer) => createHmac("sha256", key).update(data).digest();

/** HKDF de um só bloco (todas as saídas aqui têm ≤ 32 bytes). */
function hkdf(salt: Buffer, ikm: Buffer, info: Buffer, length: number) {
  const prk = hmac(salt, ikm);
  return hmac(prk, Buffer.concat([info, Buffer.from([1])])).subarray(0, length);
}

/**
 * Cifra `plaintext` para o browser (RFC 8291). `salt` e `serverKeys` só se passam nos testes.
 * Devolve o corpo completo do pedido (cabeçalho aes128gcm + texto cifrado).
 */
export function encryptPayload(
  plaintext: Buffer,
  p256dh: string,
  authSecret: string,
  opts: { salt?: Buffer; serverPrivateKey?: Buffer } = {}
): Buffer {
  const uaPublic = fromB64url(p256dh);
  const auth = fromB64url(authSecret);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error("p256dh inválida");
  if (auth.length !== 16) throw new Error("auth inválida");

  const ecdh = createECDH("prime256v1");
  if (opts.serverPrivateKey) ecdh.setPrivateKey(opts.serverPrivateKey);
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(uaPublic);

  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = hkdf(auth, sharedSecret, keyInfo, 32);
  const salt = opts.salt ?? randomBytes(16);
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);

  // Um só registo: texto + delimitador 0x02 (último registo).
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

/** Cabeçalho Authorization VAPID (JWT ES256 válido por 12 h). */
export function vapidAuthorization(endpoint: string, keys: VapidKeys, nowSec = Math.floor(Date.now() / 1000)): string {
  const pub = fromB64url(keys.publicKey);
  if (pub.length !== 65) throw new Error("Chave pública VAPID inválida");
  const key = createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: keys.privateKey, x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33, 65)) },
    format: "jwk",
  });
  const header = b64url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64url(Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSec + 12 * 3600, sub: keys.subject })));
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${header}.${payload}.${b64url(signature)}, k=${keys.publicKey}`;
}

/** Lê as chaves VAPID do ambiente. Devolve null se não estiverem configuradas. */
export function readVapidKeys(): VapidKeys | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  const subject = process.env.VAPID_SUBJECT?.trim() || "https://aulora-plataforma-vpkf.vercel.app";
  return { publicKey, privateKey, subject };
}

/** Envia uma notificação. `gone` = o dispositivo já não existe (apagar a subscrição). */
export async function sendPush(sub: PushSubscriptionKeys, message: object, keys: VapidKeys, ttlSeconds = 3600): Promise<PushResult> {
  if (!isAllowedEndpoint(sub.endpoint)) return { ok: false, status: 0, gone: true };
  let body: Buffer;
  try {
    body = encryptPayload(Buffer.from(JSON.stringify(message)), sub.p256dh, sub.auth);
  } catch {
    return { ok: false, status: 0, gone: true }; // chaves do browser inválidas
  }
  try {
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: vapidAuthorization(sub.endpoint, keys),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(ttlSeconds),
        Urgency: "high",
      },
      body: new Uint8Array(body),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: res.status === 404 || res.status === 410 };
  } catch {
    return { ok: false, status: 0, gone: false };
  }
}
