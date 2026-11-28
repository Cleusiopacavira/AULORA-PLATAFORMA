import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeNext } from "./safe-redirect.ts";

test("aceita caminhos internos", () => {
  assert.equal(sanitizeNext("/dashboard"), "/dashboard");
  assert.equal(sanitizeNext("/dashboard/tasks?x=1#a"), "/dashboard/tasks?x=1#a");
});

test("rejeita open redirects", () => {
  for (const bad of [
    "//evil.com",
    "https://evil.com",
    "http://evil.com/x",
    "/\\evil.com",
    "javascript:alert(1)",
    "evil.com",
    "/\t/evil.com",
  ]) {
    assert.equal(sanitizeNext(bad), "/dashboard", bad);
  }
});

test("usa o fallback quando vazio", () => {
  assert.equal(sanitizeNext(null), "/dashboard");
  assert.equal(sanitizeNext(undefined, "/login"), "/login");
  assert.equal(sanitizeNext(""), "/dashboard");
});
