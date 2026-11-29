import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDisplayName, fileTypeFor, formatBytes, storageSlug } from "./files.ts";

test("tipos aceites pela extensão", () => {
  assert.equal(fileTypeFor("Resumo.PDF")?.mime, "application/pdf");
  assert.equal(fileTypeFor("quadro.jpg")?.kind, "image");
  assert.equal(fileTypeFor("aula 3.pptx")?.kind, "slides");
  assert.equal(fileTypeFor("notas.md")?.mime, "text/markdown");
  for (const bad of ["virus.exe", "pagina.html", "logo.svg", "script.js", "sem-extensao", "arquivo.zip", "x.pdf.exe"]) {
    assert.equal(fileTypeFor(bad), null, bad);
  }
});

test("nomes seguros", () => {
  assert.equal(cleanDisplayName("C:\\Users\\x\\Cálculo II — resumo.pdf"), "Cálculo II — resumo.pdf");
  assert.equal(cleanDisplayName("../../etc/passwd"), "passwd");
  assert.equal(cleanDisplayName('a<b>c:"d"|e?.pdf'), "abcde.pdf");
  const long = cleanDisplayName("x".repeat(300) + ".pdf");
  assert.equal(long.length, 200);
  assert.ok(long.endsWith("….pdf"));
  assert.equal(storageSlug("Cálculo II — Resumo Final.PDF"), "calculo-ii-resumo-final.pdf");
  assert.equal(storageSlug("../../ .pdf"), "ficheiro.pdf");
  assert.match(storageSlug("Ñandú çà.docx"), /^[a-z0-9-]+\.docx$/);
});

test("tamanhos", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2 KB");
  assert.equal(formatBytes(3.5 * 1024 * 1024), "3,5 MB");
  assert.equal(formatBytes(20 * 1024 * 1024), "20 MB");
});
