export interface DatabaseErrorLike {
  message?: string | null;
  code?: string | null;
  details?: string | null;
  hint?: string | null;
}

const KNOWN_BUSINESS_RULES: Array<{ pattern: RegExp; userMessage: string }> = [
  {
    pattern: /assigned officer.*inactive|inactive officer/i,
    userMessage: "The selected officer is inactive and cannot be assigned.",
  },
  {
    pattern: /different department|department.*match/i,
    userMessage: "The selected officer belongs to a different department than this complaint.",
  },
  {
    pattern: /assigned officer does not exist|does not hold the officer role/i,
    userMessage: "The selected officer account is not an active municipal officer.",
  },
  {
    pattern: /reassign or unassign|assigned complaints.*department|cannot change.*department/i,
    userMessage: "Reassign or unassign this officer's active complaints before changing their department.",
  },
  {
    pattern: /rejection.*remark|remark.*reject/i,
    userMessage: "Official remarks are required when rejecting a complaint.",
  },
];

export function mapSafeDatabaseError(
  error: DatabaseErrorLike | null | undefined,
  fallback: string,
): string {
  const msg = typeof error?.message === "string" ? error.message : "";
  if (msg) {
    for (const rule of KNOWN_BUSINESS_RULES) {
      if (rule.pattern.test(msg)) {
        return rule.userMessage;
      }
    }
  }
  return fallback;
}

export function handleActionDbError(
  context: string,
  error: DatabaseErrorLike | null | undefined,
  fallback: string,
): string {
  if (error) {
    console.error(`[CiviTrack:${context}] Database operation failed`, {
      code: error.code ?? "unknown",
    });
  }
  return mapSafeDatabaseError(error, fallback);
}
