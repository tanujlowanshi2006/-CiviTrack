import { z } from "zod";

const uuidSchema = z.string().uuid();

export interface DeleteOwnIssueAdapter {
  fetchOwnReportedIssue: (
    issueId: string,
    userId: string,
  ) => Promise<{ data: { photo_url: string | null } | null; error: { message?: string | null; code?: string | null } | null }>;
  deleteOwnReportedIssue: (
    issueId: string,
    userId: string,
  ) => Promise<{ error: { message?: string | null; code?: string | null } | null }>;
  removeStoragePhoto: (path: string) => Promise<void>;
}

export interface DeleteOwnIssueResult {
  deleted: boolean;
  storageRemoved: boolean;
  reason?: "invalid_id" | "unauthenticated" | "not_found_or_unauthorized" | "db_error";
}

/**
 * Executes citizen self-deletion of a reported complaint with strict guard ordering:
 * 1. Validate UUID.
 * 2. Require authenticated user ID.
 * 3. Fetch owned `reported` issue record.
 * 4. Delete owned `reported` issue record and check for DB errors immediately.
 * 5. Remove private Storage photo ONLY after DB deletion succeeds.
 */
export async function executeDeleteOwnIssue(
  issueId: string,
  userId: string | null | undefined,
  adapter: DeleteOwnIssueAdapter,
): Promise<DeleteOwnIssueResult> {
  const parsedId = uuidSchema.safeParse(issueId);
  if (!parsedId.success) {
    return { deleted: false, storageRemoved: false, reason: "invalid_id" };
  }
  const validIssueId = parsedId.data;
  if (!userId) {
    return { deleted: false, storageRemoved: false, reason: "unauthenticated" };
  }

  const { data: target, error: fetchErr } = await adapter.fetchOwnReportedIssue(validIssueId, userId);
  if (fetchErr) {
    console.error("[CiviTrack:deleteOwnIssue:fetch] Database operation failed", {
      code: fetchErr.code ?? "unknown",
    });
    return { deleted: false, storageRemoved: false, reason: "db_error" };
  }
  if (!target) {
    return { deleted: false, storageRemoved: false, reason: "not_found_or_unauthorized" };
  }

  const { error: deleteErr } = await adapter.deleteOwnReportedIssue(validIssueId, userId);
  if (deleteErr) {
    console.error("[CiviTrack:deleteOwnIssue:delete] Database operation failed", {
      code: deleteErr.code ?? "unknown",
    });
    return { deleted: false, storageRemoved: false, reason: "db_error" };
  }

  let storageRemoved = false;
  if (target.photo_url && !/^https?:\/\//i.test(target.photo_url)) {
    await adapter.removeStoragePhoto(target.photo_url);
    storageRemoved = true;
  }

  return { deleted: true, storageRemoved };
}
