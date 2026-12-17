import type { Metadata } from "next";
import { Suspense } from "react";
import { checkAdminAccess } from "@/lib/auth";
import { getAdminAnalytics } from "@/lib/queries";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminAnalyticsClient } from "@/components/admin/admin-analytics-client";

export const metadata: Metadata = {
  title: "Analytics Dashboard",
  description:
    "Live Bhopal Municipal Corporation complaint analytics, department distribution, category breakdown, and monthly resolution trends.",
};

type PresetKey = "all" | "7d" | "30d" | "90d" | "6m" | "1y" | "custom";
const VALID_PRESETS = new Set<PresetKey>(["all", "7d", "30d", "90d", "6m", "1y", "custom"]);

async function AdminAnalyticsLoader({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await checkAdminAccess("/admin/analytics");
  if (!access.allowed) {
    return <AdminAccessDenied email={access.user.email} />;
  }

  const sp = await searchParamsPromise;
  const rawFrom = typeof sp.from === "string" ? sp.from : null;
  const rawTo = typeof sp.to === "string" ? sp.to : null;
  const rawRange = typeof sp.range === "string" && VALID_PRESETS.has(sp.range as PresetKey)
    ? (sp.range as PresetKey)
    : rawFrom || rawTo
      ? "custom"
      : "all";

  const analytics = await getAdminAnalytics({ from: rawFrom, to: rawTo });

  return <AdminAnalyticsClient data={analytics} activePreset={rawRange} />;
}

export default function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="skeleton h-32 rounded-3xl" />
          <div className="skeleton h-24 rounded-3xl" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="skeleton h-28 rounded-3xl" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="skeleton h-80 rounded-3xl lg:col-span-8" />
            <div className="skeleton h-80 rounded-3xl lg:col-span-4" />
          </div>
        </div>
      }
    >
      <AdminAnalyticsLoader searchParamsPromise={searchParams} />
    </Suspense>
  );
}
