import { test } from "node:test";
import assert from "node:assert/strict";
import { readS3Config, s3Host } from "./s3-config.ts";

const keys = { S3_BUCKET: "aulora-mochila", S3_ACCESS_KEY_ID: "id", S3_SECRET_ACCESS_KEY: "secret" };

test("Backblaze B2: região tirada do endereço", () => {
  const c = readS3Config({ ...keys, S3_ENDPOINT: "https://s3.us-west-004.backblazeb2.com/" });
  assert.deepEqual(c, { host: "s3.us-west-004.backblazeb2.com", region: "us-west-004", bucket: "aulora-mochila", accessKeyId: "id", secretAccessKey: "secret" });
});

test("Cloudflare R2 (variáveis antigas) e região explícita", () => {
  const r2 = readS3Config({ R2_ACCOUNT_ID: "6fc474f5c883d4da6e72e9202656c1ed", R2_BUCKET: "aulora-mochila", R2_ACCESS_KEY_ID: "a", R2_SECRET_ACCESS_KEY: "b" });
  assert.equal(r2?.host, "6fc474f5c883d4da6e72e9202656c1ed.r2.cloudflarestorage.com");
  assert.equal(r2?.region, "auto");
  assert.equal(readS3Config({ ...keys, S3_ENDPOINT: "s3.eu.exemplo.com", S3_REGION: "eu-1" })?.region, "eu-1");
});

test("recusa configurações incompletas ou perigosas", () => {
  assert.equal(readS3Config({ ...keys }), null);
  assert.equal(readS3Config({ ...keys, S3_ENDPOINT: "s3.us-west-004.backblazeb2.com", S3_SECRET_ACCESS_KEY: "" }), null);
  assert.equal(readS3Config({ ...keys, S3_ENDPOINT: "s3.us-west-004.backblazeb2.com", S3_BUCKET: "Mau_Nome" }), null);
  for (const bad of ["localhost", "127.0.0.1", "169.254.169.254", "http://exemplo", "a b.com"]) assert.equal(s3Host({ S3_ENDPOINT: bad }), null, bad);
});
