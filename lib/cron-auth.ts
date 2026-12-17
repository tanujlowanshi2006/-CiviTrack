import { timingSafeEqual } from "node:crypto";

export const MIN_CRON_SECRET_LENGTH = 16;

export type CronAuthResult =
  | { ok: true; status: 200 }
  | { ok: false; status: 401 | 503; error: string };

/**
 * Verifies a Bearer token against a server-side cron secret using
 * constant-time comparison (`crypto.timingSafeEqual`), safely guarding
 * against unequal UTF-8 byte lengths.
 *
 * Returns a generic 503 message when the server secret is missing or too short
 * so environment variable names and internal function names are never disclosed.
 */
export function verifyCronBearerToken(
  authHeader: string | null | undefined,
  expectedSecret: string | null | undefined,
): CronAuthResult {
  if (!expectedSecret || expectedSecret.length < MIN_CRON_SECRET_LENGTH) {
    return {
      ok: false,
      status: 503,
      error: "Scheduler endpoint is not configured.",
    };
  }

  const header = authHeader ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const tokenBuf = Buffer.from(token, "utf8");
  const expectedBuf = Buffer.from(expectedSecret, "utf8");

  if (tokenBuf.length !== expectedBuf.length || !timingSafeEqual(tokenBuf, expectedBuf)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  return { ok: true, status: 200 };
}
