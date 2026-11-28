import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluatePassword,
  isValidEmail,
  isValidFullName,
  normalizeEmail,
} from "./validation.ts";

test("normaliza e valida emails", () => {
  assert.equal(normalizeEmail("  Ana@Exemplo.COM "), "ana@exemplo.com");
  assert.equal(isValidEmail("ana@exemplo.com"), true);
  assert.equal(isValidEmail("ana@exemplo"), false);
  assert.equal(isValidEmail("ana exemplo@x.com"), false);
});

test("valida nome completo", () => {
  assert.equal(isValidFullName("Ana Silva"), true);
  assert.equal(isValidFullName("  A "), false);
});

test("avalia palavras-passe", () => {
  assert.ok(evaluatePassword("abc").errors.length > 0);
  assert.ok(evaluatePassword("abcdefgh").errors.length > 0); // sem número
  assert.ok(evaluatePassword("12345678").errors.length > 0); // sem letra
  assert.equal(evaluatePassword("Aulora2026").errors.length, 0);
  assert.ok(evaluatePassword("Aulora2026!xyz").score >= 3);
});
