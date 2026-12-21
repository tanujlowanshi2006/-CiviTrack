import clsx, { type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/** Human-friendly ticket number derived from the issue UUID, e.g. CT-3F9A1C */
export function ticketId(id: string) {
  return `CT-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

/** Relative time like "3 days ago". Call only in dynamic / cached server code or event handlers. */
export function timeAgo(date: string | Date, now: Date = new Date()) {
  const d = typeof date === "string" ? new Date(date) : date;
  const seconds = Math.round((now.getTime() - d.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("en-IN", { numeric: "auto" });
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
    [4.345, "week"],
    [12, "month"],
    [Number.POSITIVE_INFINITY, "year"],
  ];
  let value = seconds;
  for (const [size, unit] of steps) {
    if (Math.abs(value) < size) return rtf.format(-Math.round(value), unit);
    value /= size;
  }
  return d.toLocaleDateString("en-IN");
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(date: string | Date, withTime = false) {
  const d = typeof date === "string" ? new Date(date) : date;
  // Offset UTC timestamp by +05:30 (Asia/Kolkata) deterministically so Node SSR and browser hydration produce identical text
  const ist = new Date(d.getTime() + (5 * 60 + 30) * 60 * 1000);
  const day = ist.getUTCDate();
  const mon = MONTHS_SHORT[ist.getUTCMonth()] ?? "";
  const year = ist.getUTCFullYear();
  if (!withTime) return `${day} ${mon} ${year}`;

  const h24 = ist.getUTCHours();
  const mins = String(ist.getUTCMinutes()).padStart(2, "0");
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${day} ${mon} ${year}, ${h12}:${mins} ${suffix}`;
}

export function initials(name: string | null | undefined) {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** Only allow safe same-site relative redirects. */
export function safeNext(next: string | null | undefined, fallback = "/me"): string {
  if (typeof next !== "string") return fallback;
  const trimmed = next.trim();
  if (!trimmed) return fallback;

  // Reject ASCII control characters (CR, LF, TAB, NUL, DEL) and backslashes
  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) return fallback;

  // Must start with a single leading slash (rejects external URLs and //evil.com)
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;

  // Reject malformed percent-encoding and encoded backslash / control / double-slash bypasses
  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }
  if (/[\u0000-\u001F\u007F\\]/.test(decoded) || decoded.startsWith("//")) {
    return fallback;
  }

  // Final origin validation against a fixed dummy origin
  try {
    const parsed = new URL(trimmed, "https://civitrack.invalid");
    if (parsed.origin !== "https://civitrack.invalid") return fallback;
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
