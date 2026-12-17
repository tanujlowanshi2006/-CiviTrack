import test from "node:test";
import assert from "node:assert/strict";
import { verifyCronBearerToken } from "../lib/cron-auth.ts";

const TEST_SECRET = "test-cron-secret-value-0123456789";

test("1. Valid Bearer token returns 200 ok", () => {
  const res = verifyCronBearerToken(`Bearer ${TEST_SECRET}`, TEST_SECRET);
  assert.deepEqual(res, { ok: true, status: 200 });
});

test("2. Invalid token of equal length returns 401 Unauthorized", () => {
  const wrongSameLen = "test-cron-secret-value-0123456780";
  assert.equal(wrongSameLen.length, TEST_SECRET.length);
  const res = verifyCronBearerToken(`Bearer ${wrongSameLen}`, TEST_SECRET);
  assert.deepEqual(res, { ok: false, status: 401, error: "Unauthorized" });
});

test("3. Unequal token lengths (shorter, longer, multibyte UTF-8) return 401 without throwing", () => {
  assert.deepEqual(verifyCronBearerToken("Bearer short", TEST_SECRET), {
    ok: false,
    status: 401,
    error: "Unauthorized",
  });
  assert.deepEqual(verifyCronBearerToken(`Bearer ${TEST_SECRET}-extra`, TEST_SECRET), {
    ok: false,
    status: 401,
    error: "Unauthorized",
  });
  // Same UTF-16 code-unit length as a 16-char ASCII secret, different UTF-8 byte length
  const ascii16 = "aaaaaaaaaaaaaaaa";
  const utf8Multi16 = "aaaaaaaaaaaaaaaé";
  assert.equal(ascii16.length, utf8Multi16.length);
  assert.deepEqual(verifyCronBearerToken(`Bearer ${utf8Multi16}`, ascii16), {
    ok: false,
    status: 401,
    error: "Unauthorized",
  });
});

test("4. Missing, empty, or non-Bearer Authorization header returns 401 Unauthorized", () => {
  for (const header of [null, undefined, "", "Bearer ", "Bearer    ", `Basic ${TEST_SECRET}`]) {
    assert.deepEqual(verifyCronBearerToken(header, TEST_SECRET), {
      ok: false,
      status: 401,
      error: "Unauthorized",
    });
  }
});

test("5. Missing or short server secret returns generic 503 without leaking internal names", () => {
  for (const secret of [undefined, null, "", "too-short-15chr"]) {
    const res = verifyCronBearerToken(`Bearer ${TEST_SECRET}`, secret);
    assert.equal(res.ok, false);
    assert.equal(res.status, 503);
    assert.equal(res.error, "Scheduler endpoint is not configured.");
    assert.doesNotMatch(res.error, /SLA_CRON_SECRET|run_sla_escalation_job|pg_cron/i);
  }
});
