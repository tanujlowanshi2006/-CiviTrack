import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { handleActionDbError, mapSafeDatabaseError } from "../lib/action-errors.ts";

test("1. Raw PostgreSQL/Supabase errors are never exposed to clients", () => {
  const rawErrors = [
    { code: "42501", message: 'new row violates row-level security policy for table "issues"' },
    { code: "23503", message: 'insert or update on table "officers" violates foreign key constraint "officers_department_id_fkey"' },
    { code: "42P01", message: 'relation "public.notifications" does not exist' },
    { code: "22P02", message: 'invalid input syntax for type uuid: "bad-id"' },
    { code: "PGRST204", message: "Could not find the 'secret_col' column of 'profiles' in the schema cache" },
  ];

  const fallback = "Could not complete request. Please try again.";
  for (const err of rawErrors) {
    const out = mapSafeDatabaseError(err, fallback);
    assert.equal(out, fallback);
    assert.doesNotMatch(out, /row-level security|foreign key|constraint|relation|schema cache|uuid|public\./i);
  }
});

test("2. Known business-rule trigger errors map to static safe messages without echoing raw SQL text", () => {
  const inactive = mapSafeDatabaseError(
    { code: "P0001", message: "Assigned officer is inactive (user_id=11111111-1111-4111-8111-111111111111)" },
    "Fallback",
  );
  assert.equal(inactive, "The selected officer is inactive and cannot be assigned.");
  assert.doesNotMatch(inactive, /11111111/);

  const deptMismatch = mapSafeDatabaseError(
    { code: "P0001", message: "Assigned officer belongs to a different department than issue" },
    "Fallback",
  );
  assert.equal(deptMismatch, "The selected officer belongs to a different department than this complaint.");

  const deptLocked = mapSafeDatabaseError(
    { code: "P0001", message: "Cannot change officer department while complaints are assigned; reassign or unassign first" },
    "Fallback",
  );
  assert.equal(
    deptLocked,
    "Reassign or unassign this officer's active complaints before changing their department.",
  );
});

test("3. handleActionDbError logs only safe context/code metadata and returns generic fallback", () => {
  const logged = [];
  const origError = console.error;
  console.error = (...args) => logged.push(args);
  try {
    const out = handleActionDbError(
      "adminDeleteComplaint",
      {
        code: "42501",
        message: 'permission denied for table issues; secret_token=abc123 user=victim@example.com',
        details: "Key (id)=(secret-row) failed",
      },
      "Could not delete complaint. Please try again.",
    );
    assert.equal(out, "Could not delete complaint. Please try again.");
    assert.equal(logged.length, 1);
    const serialized = JSON.stringify(logged[0]);
    assert.match(serialized, /adminDeleteComplaint/);
    assert.match(serialized, /42501/);
    assert.doesNotMatch(serialized, /secret_token|victim@example\.com|secret-row|permission denied/i);
  } finally {
    console.error = origError;
  }
});

test("4. admin.ts and notifications.ts do not return raw error.message directly and preserve schema-cache fallbacks", () => {
  for (const file of ["lib/actions/admin.ts", "lib/actions/notifications.ts"]) {
    const src = fs.readFileSync(path.resolve(file), "utf8");
    // Ensure no `error: <x>.message` or `error: <x>?.message` remains
    assert.doesNotMatch(
      src,
      /error\s*:\s*[a-zA-Z0-9_]+\??\.message\b/,
      `${file} must not return raw database error.message to clients`,
    );
    assert.match(src, /handleActionDbError\(/, `${file} should sanitize database errors via handleActionDbError`);
  }

  const notifSrc = fs.readFileSync(path.resolve("lib/actions/notifications.ts"), "utf8");
  const fallbackMatches = notifSrc.match(/error\.message\.includes\("notifications"\)\s*&&\s*error\.message\.includes\("schema cache"\)/g) ?? [];
  assert.equal(fallbackMatches.length, 2, "notifications.ts must preserve both schema-cache fallback checks");
});
