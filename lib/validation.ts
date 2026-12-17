import { z } from "zod";

export const uuidSchema = z.string().uuid();

/**
 * Validates an ID as a canonical UUID using Zod `safeParse`.
 * Returns the parsed UUID string when valid, or `null` otherwise.
 */
export function parseUuid(value: unknown): string | null {
  const result = uuidSchema.safeParse(value);
  return result.success ? result.data : null;
}
