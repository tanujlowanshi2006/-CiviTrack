import { z } from "zod";

export const uuidSchema = z.string().uuid();

export function parseUuid(value: unknown): string | null {
  const result = uuidSchema.safeParse(value);
  return result.success ? result.data : null;
}
