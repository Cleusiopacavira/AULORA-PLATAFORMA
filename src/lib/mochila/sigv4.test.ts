import { test } from "node:test";
import assert from "node:assert/strict";
import { awsEncode, presignUrl } from "./sigv4.ts";

// Exemplo oficial da AWS ("Authenticating Requests: Using Query Parameters", GET com URL pré-assinado).
test("assinatura igual ao exemplo oficial da AWS", () => {
  const url = presignUrl({
    method: "GET",
    host: "examplebucket.s3.amazonaws.com",
    path: "/test.txt",
    region: "us-east-1",
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    expiresIn: 86400,
    date: new Date("2013-05-24T00:00:00Z"),
  });
  assert.equal(
    url,
    "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404"
  );
});

test("PUT assina content-length e content-type; parâmetros extra entram na assinatura", () => {
  const base = {
    method: "PUT" as const,
    host: "abc.r2.cloudflarestorage.com",
    path: "/aulora-mochila/u1/ficheiro.pdf",
    region: "auto",
    accessKeyId: "id",
    secretAccessKey: "secret",
    expiresIn: 600,
    date: new Date("2026-11-29T12:00:00Z"),
  };
  const a = presignUrl({ ...base, headers: { "Content-Length": "1000", "Content-Type": "application/pdf" } });
  const b = presignUrl({ ...base, headers: { "Content-Length": "2000", "Content-Type": "application/pdf" } });
  assert.match(a, /X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost/);
  assert.notEqual(a.split("X-Amz-Signature=")[1], b.split("X-Amz-Signature=")[1]);
  const d = presignUrl({ ...base, method: "GET", query: { "response-content-disposition": 'attachment; filename="a b.pdf"' } });
  assert.match(d, /response-content-disposition=attachment%3B%20filename%3D%22a%20b\.pdf%22/);
  assert.equal(awsEncode("a!'()*b"), "a%21%27%28%29%2Ab");
});
