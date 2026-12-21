import test from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "../lib/utils.ts";

test("1. Valid internal relative paths are allowed", () => {
  assert.equal(safeNext("/"), "/");
  assert.equal(safeNext("/me"), "/me");
  assert.equal(safeNext("/issues/new"), "/issues/new");
  assert.equal(
    safeNext("/issues/11111111-1111-4111-8111-111111111111"),
    "/issues/11111111-1111-4111-8111-111111111111",
  );
  assert.equal(safeNext("/admin/issues?status=reported#top"), "/admin/issues?status=reported#top");
  assert.equal(safeNext("/issues?q=MP%20Nagar"), "/issues?q=MP%20Nagar");
  assert.equal(safeNext("  /officer  "), "/officer");
});

test("2. External absolute URLs and non-HTTP schemes are rejected", () => {
  const external = [
    "https://evil.com",
    "http://evil.com/me",
    "https://evil.com/login?next=/me",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "evil.com/me",
  ];
  for (const target of external) {
    assert.equal(safeNext(target), "/me", `Expected fallback for ${target}`);
  }
});

test("3. Protocol-relative URLs are rejected", () => {
  for (const target of ["//evil.com", "///evil.com", "//evil.com/me", "////evil.com"]) {
    assert.equal(safeNext(target), "/me", `Expected fallback for ${target}`);
  }
});

test("4. Backslash-based redirect bypasses are rejected", () => {
  const backslashAttempts = [
    "\\evil.com",
    "/\\evil.com",
    "\\/evil.com",
    "/\\\\evil.com",
    "/me\\..\\evil",
  ];
  for (const target of backslashAttempts) {
    assert.equal(safeNext(target), "/me", `Expected fallback for ${target}`);
  }
});

test("5. Encoded, control-character, and malformed bypass attempts are rejected", () => {
  const bypasses = [
    "/%5Cevil.com",
    "/%5cevil.com",
    "/%2Fevil.com",
    "/%2F%2Fevil.com",
    "/me%0d%0aLocation:%20https://evil.com",
    "/me\r\nLocation: https://evil.com",
    "/me\t/admin",
    "/me\u0000",
    "/%E0%A4%A", // malformed percent encoding
    "/%ZZ", // malformed percent encoding
  ];
  for (const target of bypasses) {
    assert.equal(safeNext(target), "/me", `Expected fallback for ${JSON.stringify(target)}`);
  }
});

test("6. Empty, missing, and custom-fallback values are handled safely", () => {
  assert.equal(safeNext(null), "/me");
  assert.equal(safeNext(undefined), "/me");
  assert.equal(safeNext(""), "/me");
  assert.equal(safeNext("   "), "/me");
  assert.equal(safeNext("/\\evil.com", "/admin"), "/admin");
  assert.equal(safeNext(null, "/"), "/");
});
