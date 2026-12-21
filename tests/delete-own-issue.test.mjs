import test from "node:test";
import assert from "node:assert/strict";
import { executeDeleteOwnIssue } from "../lib/delete-own-issue.ts";

const VALID_ISSUE_ID = "11111111-1111-4111-8111-111111111111";
const OWNER_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_USER_ID = "33333333-3333-4333-8333-333333333333";
const PRIVATE_PHOTO_PATH = `${OWNER_ID}/1700000000000-abcd1234.jpg`;

test("1. Database deletion failure prevents Storage photo removal", async () => {
  const removed = [];
  const origError = console.error;
  console.error = () => {};
  try {
    const res = await executeDeleteOwnIssue(VALID_ISSUE_ID, OWNER_ID, {
      fetchOwnReportedIssue: async () => ({
        data: { photo_url: PRIVATE_PHOTO_PATH },
        error: null,
      }),
      deleteOwnReportedIssue: async () => ({
        error: { code: "42501", message: "permission denied for table issues" },
      }),
      removeStoragePhoto: async (p) => {
        removed.push(p);
      },
    });

    assert.deepEqual(res, { deleted: false, storageRemoved: false, reason: "db_error" });
    assert.deepEqual(removed, []);
  } finally {
    console.error = origError;
  }
});

test("2. Database deletion success removes private Storage photo", async () => {
  const removed = [];
  const res = await executeDeleteOwnIssue(VALID_ISSUE_ID, OWNER_ID, {
    fetchOwnReportedIssue: async () => ({
      data: { photo_url: PRIVATE_PHOTO_PATH },
      error: null,
    }),
    deleteOwnReportedIssue: async () => ({ error: null }),
    removeStoragePhoto: async (p) => {
      removed.push(p);
    },
  });

  assert.deepEqual(res, { deleted: true, storageRemoved: true });
  assert.deepEqual(removed, [PRIVATE_PHOTO_PATH]);
});

test("3. Database deletion success with external/null photo_url skips Storage removal cleanly", async () => {
  const removed = [];
  for (const photoUrl of [null, "https://example.com/photo.jpg"]) {
    const res = await executeDeleteOwnIssue(VALID_ISSUE_ID, OWNER_ID, {
      fetchOwnReportedIssue: async () => ({ data: { photo_url: photoUrl }, error: null }),
      deleteOwnReportedIssue: async () => ({ error: null }),
      removeStoragePhoto: async (p) => {
        removed.push(p);
      },
    });
    assert.deepEqual(res, { deleted: true, storageRemoved: false });
  }
  assert.deepEqual(removed, []);
});

test("4. Unauthorized user cannot delete another user's complaint or remove their photo", async () => {
  let deleteCalled = false;
  let storageCalled = false;

  const res = await executeDeleteOwnIssue(VALID_ISSUE_ID, OTHER_USER_ID, {
    fetchOwnReportedIssue: async (_id, uid) => ({
      data: uid === OWNER_ID ? { photo_url: PRIVATE_PHOTO_PATH } : null,
      error: null,
    }),
    deleteOwnReportedIssue: async () => {
      deleteCalled = true;
      return { error: null };
    },
    removeStoragePhoto: async () => {
      storageCalled = true;
    },
  });

  assert.deepEqual(res, {
    deleted: false,
    storageRemoved: false,
    reason: "not_found_or_unauthorized",
  });
  assert.equal(deleteCalled, false);
  assert.equal(storageCalled, false);
});

test("5. Invalid or empty UUID is rejected before any DB or Storage call", async () => {
  let anyCall = false;
  for (const badId of ["", "   ", "not-a-uuid", "11111111-1111-4111-8111-11111111111"]) {
    const res = await executeDeleteOwnIssue(badId, OWNER_ID, {
      fetchOwnReportedIssue: async () => {
        anyCall = true;
        return { data: null, error: null };
      },
      deleteOwnReportedIssue: async () => {
        anyCall = true;
        return { error: null };
      },
      removeStoragePhoto: async () => {
        anyCall = true;
      },
    });
    assert.deepEqual(res, { deleted: false, storageRemoved: false, reason: "invalid_id" });
  }
  assert.equal(anyCall, false);
});
