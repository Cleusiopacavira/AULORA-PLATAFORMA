import { test } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from "node:crypto";
import { b64url, encryptPayload, fromB64url, isAllowedEndpoint, vapidAuthorization } from "./webpush.ts";

// RFC 8291, Apêndice A (exemplo oficial).
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  uaPrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  body: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

test("cifra igual ao exemplo do RFC 8291", () => {
  const out = encryptPayload(Buffer.from(RFC.plaintext), RFC.uaPublic, RFC.auth, {
    salt: fromB64url(RFC.salt),
    serverPrivateKey: fromB64url(RFC.asPrivate),
  });
  assert.equal(b64url(out), RFC.body);
});

/** Decifra como um browser faria (lado do recetor), para testar com chaves aleatórias. */
function decrypt(body: Buffer, uaPrivate: Buffer, auth: Buffer) {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen);
  const data = body.subarray(21 + idlen);
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(uaPrivate);
  const shared = ecdh.computeSecret(asPublic);
  const h = (k: Buffer, d: Buffer) => createHmac("sha256", k).update(d).digest();
  const kdf = (s: Buffer, ikm: Buffer, info: string | Buffer, n: number) =>
    h(h(s, ikm), Buffer.concat([Buffer.from(info), Buffer.from([1])])).subarray(0, n);
  const ikm = kdf(auth, shared, Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), asPublic]), 32);
  const cek = kdf(salt, ikm, "Content-Encoding: aes128gcm\0", 16);
  const nonce = kdf(salt, ikm, "Content-Encoding: nonce\0", 12);
  const d = createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(data.subarray(data.length - 16));
  const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2);
  return plain.subarray(0, -1).toString();
}

test("cifra com chaves aleatórias e o browser consegue decifrar", () => {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = Buffer.alloc(16, 7);
  const msg = JSON.stringify({ title: "Daqui a 15 min: Cálculo II", body: "Aula · 10:30" });
  const out = encryptPayload(Buffer.from(msg), b64url(ua.getPublicKey()), b64url(auth));
  assert.equal(decrypt(out, ua.getPrivateKey(), auth), msg);
  // nunca o mesmo resultado duas vezes (sal e chave efémera novos)
  assert.notEqual(b64url(out), b64url(encryptPayload(Buffer.from(msg), b64url(ua.getPublicKey()), b64url(auth))));
  // não serve como cifra genérica: chaves inválidas são recusadas
  assert.throws(() => encryptPayload(Buffer.from("x"), "abc", b64url(auth)));
});

test("VAPID: JWT ES256 válido, com aud = origem do serviço", () => {
  const k = createECDH("prime256v1");
  k.generateKeys();
  const keys = { publicKey: b64url(k.getPublicKey()), privateKey: b64url(k.getPrivateKey()), subject: "https://exemplo.ao" };
  const h = vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", keys, 1_000_000);
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
  assert.ok(m);
  assert.equal(m[4], keys.publicKey);
  const payload = JSON.parse(fromB64url(m[2]).toString());
  assert.deepEqual(payload, { aud: "https://fcm.googleapis.com", exp: 1_000_000 + 43200, sub: "https://exemplo.ao" });
  const pub = createPublicKey({
    key: { kty: "EC", crv: "P-256", x: b64url(k.getPublicKey().subarray(1, 33)), y: b64url(k.getPublicKey().subarray(33)) },
    format: "jwk",
  });
  assert.ok(verify("sha256", Buffer.from(`${m[1]}.${m[2]}`), { key: pub, dsaEncoding: "ieee-p1363" }, fromB64url(m[3])));
});

test("só aceita serviços de push conhecidos", () => {
  for (const ok of [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
    "https://web.push.apple.com/abc",
  ]) assert.ok(isAllowedEndpoint(ok), ok);
  for (const bad of [
    "http://fcm.googleapis.com/x",
    "https://fcm.googleapis.com.evil.com/x",
    "https://evil.com/fcm.googleapis.com",
    "https://fcm.googleapis.com:8443/x",
    "https://user@fcm.googleapis.com/x",
    "https://localhost/x",
    "https://169.254.169.254/latest",
    "",
    null,
  ]) assert.ok(!isAllowedEndpoint(bad), String(bad));
});
