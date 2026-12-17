import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseUuid, uuidSchema } from "../lib/validation.ts";

test("1. Valid canonical UUIDs pass Zod safeParse", () => {
  const valid = [
    "11111111-1111-4111-8111-111111111111",
    "d1a10001-48f2-4a20-9001-000000000001",
    "D1A10001-48F2-4A20-9001-000000000001",
    "550e8400-e29b-41d4-a716-446655440000",
  ];
  for (const id of valid) {
    assert.equal(uuidSchema.safeParse(id).success, true);
    assert.equal(parseUuid(id), id);
  }
});

test("2. Invalid and malformed UUIDs are rejected", () => {
  const invalid = [
    "not-a-uuid",
    "12345",
    "11111111-1111-4111-8111-11111111111", // truncated
    "11111111-1111-4111-8111-111111111111-extra",
    "11111111-1111-4111-8111-11111111111g", // non-hex
    "11111111111141118111111111111111", // missing hyphens
    " 11111111-1111-4111-8111-111111111111 ", // surrounding whitespace
    "' OR '1'='1",
    "../secret",
    null,
    undefined,
    42,
    {},
  ];
  for (const val of invalid) {
    assert.equal(uuidSchema.safeParse(val).success, false);
    assert.equal(parseUuid(val), null);
  }
});

test("3. Empty and whitespace-only inputs are rejected", () => {
  for (const val of ["", " ", "   ", "\t\n"]) {
    assert.equal(parseUuid(val), null);
  }
});

test("4. All four target Server Actions validate UUID before any Supabase query and retain auth checks", () => {
  const targets = [
    { file: "lib/actions/admin.ts", fn: "adminDeleteComplaint", roleCheck: 'profile?.role !== "admin"' },
    { file: "lib/actions/issues.ts", fn: "deleteOwnIssue", roleCheck: '.eq("reporter_id", user.id)' },
    { file: "lib/actions/notifications.ts", fn: "markNotificationRead", roleCheck: '.eq("user_id", user.id)' },
    { file: "lib/actions/officer.ts", fn: "officerGetAssignedIssueHistory", roleCheck: "assigned_officer_id !== user.id" },
  ];

  for (const { file, fn, roleCheck } of targets) {
    const src = fs.readFileSync(path.resolve(file), "utf8");
    const fnIdx = src.indexOf(`export async function ${fn}(`);
    assert.ok(fnIdx !== -1, `Expected ${fn} in ${file}`);

    const nextFnIdx = src.indexOf("export async function ", fnIdx + 20);
    const body = src.slice(fnIdx, nextFnIdx === -1 ? src.length : nextFnIdx);

    const parseIdx = body.indexOf("parseUuid(");
    const fromIdx = body.indexOf(".from(");
    const rpcIdx = body.indexOf(".rpc(");
    const authIdx = body.indexOf("auth.getUser()");
    const roleIdx = body.indexOf(roleCheck);

    assert.ok(parseIdx !== -1, `${fn} must call parseUuid()`);
    assert.ok(fromIdx !== -1, `${fn} should query Supabase`);
    assert.ok(parseIdx < fromIdx, `${fn} must call parseUuid() before .from()`);
    if (rpcIdx !== -1) {
      assert.ok(parseIdx < rpcIdx, `${fn} must call parseUuid() before .rpc()`);
    }
    assert.ok(authIdx !== -1 && authIdx < fromIdx, `${fn} must verify auth.getUser() before .from()`);
    assert.ok(roleIdx !== -1, `${fn} must retain authorization/ownership check (${roleCheck})`);
  }
});
