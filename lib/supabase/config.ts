export interface SupabaseConfigEnv {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  NODE_ENV?: string;
}

export interface SupabaseConfigState {
  configured: boolean;
  isProduction: boolean;
  demoModeAllowed: boolean;
  failClosed: boolean;
}

export const SERVICE_UNAVAILABLE_MESSAGE =
  "Authentication and database services are temporarily unavailable. Please try again later.";

/**
 * Evaluates Supabase configuration and enforces fail-closed behavior in production.
 * Demo mode is permitted ONLY in non-production environments when Supabase env vars
 * are intentionally unset; in production, missing configuration never activates demo mode.
 */
export function evaluateSupabaseConfig(env: SupabaseConfigEnv = process.env): SupabaseConfigState {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  const configured = Boolean(url && anonKey && !url.includes("your-project-ref"));
  const isProduction = env.NODE_ENV === "production";
  const demoModeAllowed = !configured && !isProduction;
  const failClosed = !configured && isProduction;

  return { configured, isProduction, demoModeAllowed, failClosed };
}

/**
 * Returns a safe user-facing message when Supabase is not configured:
 * - In production: generic service-unavailable message (never reveals .env.local or env var names).
 * - In development: helpful local setup hint.
 */
export function getUnconfiguredActionMessage(
  devMessage: string,
  env: SupabaseConfigEnv = process.env,
): string {
  const state = evaluateSupabaseConfig(env);
  return state.isProduction ? SERVICE_UNAVAILABLE_MESSAGE : devMessage;
}

const currentConfig = evaluateSupabaseConfig();

/** True once NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set */
export const isSupabaseConfigured = currentConfig.configured;

/** True ONLY in non-production environments when Supabase is not configured */
export const isDemoModeAllowed = currentConfig.demoModeAllowed;

/** True in production when required Supabase environment variables are missing */
export const isSupabaseMissingInProduction = currentConfig.failClosed;
