import { NextResponse } from "next/server";
import { verifyCronBearerToken } from "@/lib/cron-auth";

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
