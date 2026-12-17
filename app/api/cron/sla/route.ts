import { NextResponse } from "next/server";
import { verifyCronBearerToken } from "@/lib/cron-auth";

/**
 * Protected server-side SLA scheduler endpoint for external cron triggers
 * (e.g., Vercel Cron or GitHub Actions) when Supabase `pg_cron` is not used.
 *
 * Security:
 *  - Requires `Authorization: Bearer <secret>` verified via `crypto.timingSafeEqual`
 *    against server-only `process.env.SLA_CRON_SECRET`.
 *  - Never exposes any secret or service_role key to client bundles.
 *  - Recommended primary scheduler is Supabase `pg_cron` running `public.run_sla_escalation_job('pg_cron')`
 *    directly inside PostgreSQL with zero API keys needed.
 */
export async function POST(request: Request) {
  const auth = verifyCronBearerToken(
    request.headers.get("authorization"),
    process.env.SLA_CRON_SECRET,
  );
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  return NextResponse.json(
    {
      ok: true,
      mode: "pg_cron_recommended",
      message: "Authenticated cron probe succeeded.",
    },
    { status: 200 },
  );
}
