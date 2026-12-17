import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleCheck, Clock, FileText, LogIn, Plus, ShieldCheck, Wrench } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { getMyIssues } from "@/lib/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_ISSUES } from "@/lib/demo-data";
import { initials } from "@/lib/utils";
import { IssueCard } from "@/components/issues/issue-card";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/field";
import { PageTransition, TiltCard } from "@/components/ui/motion";

export const metadata: Metadata = {
  title: "My reports",
  description: "Track all civic complaints you have submitted in Bhopal.",
};

async function CitizenDashboardContent({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSessionUser();

  if (isSupabaseConfigured && !session) {
    redirect("/login?next=/me");
  }

  const allReports = isSupabaseConfigured && session ? await getMyIssues(session.id) : DEMO_ISSUES.slice(0, 6);
  const filterStatus = sp.status ?? "all";
  const visible =
    filterStatus === "open"
      ? allReports.filter((i) => i.status !== "resolved" && i.status !== "rejected")
      : filterStatus === "resolved"
        ? allReports.filter((i) => i.status === "resolved")
        : allReports;

  const openCount = allReports.filter((i) => i.status !== "resolved" && i.status !== "rejected").length;
  const inProgressCount = allReports.filter((i) => i.status === "in_progress").length;
  const resolvedCount = allReports.filter((i) => i.status === "resolved").length;

  const displayName = session?.profile?.full_name || session?.email?.split("@")[0] || "Bhopal Citizen (Preview)";
  const displayEmail = session?.email || "Connect Supabase to sign in with your citizen account";

  return (
    <div className="space-y-8">
      {sp.notice === "password-updated" && <Alert tone="success">Your password has been updated.</Alert>}
      {sp.notice === "deleted" && <Alert tone="info">Your newly reported issue was withdrawn.</Alert>}

      {!isSupabaseConfigured && (
        <Alert tone="info">
          <strong>Smart-City Dashboard Preview:</strong> Showing sample Bhopal citizen dockets so you can inspect the 3D cards and filters. Connect Supabase in <code className="font-mono text-xs">.env.local</code> to load your personal reports.
        </Alert>
      )}

      {/* Glassmorphic Citizen Command Banner */}
      <div className="glass-dark relative overflow-hidden rounded-3xl p-6 text-[#30151B] sm:p-8">
        <div className="bg-grid-dark pointer-events-none absolute inset-0 opacity-65" />
        <div className="pointer-events-none absolute -top-24 right-12 size-72 rounded-full bg-electric-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-12 size-64 rounded-full bg-cyber-500/20 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-electric-500 via-cyber-500 to-neon-500 font-display text-lg font-bold text-white shadow-lg ring-2 ring-[rgba(180,35,60,0.16)]">
              {initials(displayName)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-2xl font-extrabold sm:text-3xl">{displayName}</h1>
                {session?.profile?.role === "admin" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(220,38,60,0.07)] px-2.5 py-0.5 text-xs font-bold text-[#B4233C]">
                    <ShieldCheck className="size-3.5" /> Admin
                  </span>
                )}
              </div>
              <p className="truncate text-sm text-[#765B62]">{displayEmail}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {!isSupabaseConfigured && (
              <ButtonLink href="/login" variant="light" size="md">
                <LogIn className="size-4" /> Sign in page
              </ButtonLink>
            )}
            <ButtonLink href="/issues/new" variant="accent" size="md">
              <Plus className="size-4" /> File a new report
            </ButtonLink>
          </div>
        </div>

        {/* 3D Stat tiles */}
        <dl className="relative mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile icon={FileText} label="Total filed" value={allReports.length} />
          <StatTile icon={Clock} label="Open tickets" value={openCount} accent="text-[#B4233C]" />
          <StatTile icon={Wrench} label="In progress" value={inProgressCount} accent="text-[#B4233C]" />
          <StatTile icon={CircleCheck} label="Resolved" value={resolvedCount} accent="text-leaf-200" />
        </dl>
      </div>

      {/* Filter tabs + list */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-[#30151B]">Your civic dockets</h2>
          <div className="flex items-center gap-1 rounded-2xl bg-white/75 p-1 ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md">
            {[
              ["all", `All (${allReports.length})`],
              ["open", `Open (${openCount})`],
              ["resolved", `Resolved (${resolvedCount})`],
            ].map(([key, label]) => (
              <ButtonLink
                key={key}
                href={key === "all" ? "/me" : `/me?status=${key}`}
                variant={filterStatus === key ? "accent" : "ghost"}
                size="sm"
              >
                {label}
              </ButtonLink>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="glass-civic flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
            <h3 className="font-display text-xl font-bold text-[#30151B]">No reports in this view yet</h3>
            <p className="mt-1 max-w-md text-sm text-[#765B62]">
              Spotted a pothole, uncollected garbage or dark street light in Bhopal? Pin it on the map in under a minute.
            </p>
            <ButtonLink href="/issues/new" variant="accent" size="md" className="mt-5">
              <Plus className="size-4" /> Report your first issue
            </ButtonLink>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((issue) => (
              <IssueCard key={issue.id} issue={issue} showPhoto />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  accent = "text-[#30151B]",
}: {
  icon: typeof FileText;
  label: string;
  value: number;
  accent?: string;
}) {
  return (
    <TiltCard intensity={6} glare={false} className="rounded-2xl">
      <div className="glass-civic-subtle rounded-2xl p-4">
        <div className="flex items-center justify-between text-[#765B62]">
          <dt className="text-xs font-medium">{label}</dt>
          <Icon className="size-4 opacity-80" />
        </div>
        <dd className={`mt-2 font-display text-2xl font-extrabold tabular-nums sm:text-3xl ${accent}`}>{value}</dd>
      </div>
    </TiltCard>
  );
}

export default function MePage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string }>;
}) {
  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Suspense
        fallback={
          <div className="space-y-6">
            <div className="skeleton h-64 rounded-3xl" />
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              <div className="skeleton h-52 rounded-3xl" />
              <div className="skeleton h-52 rounded-3xl" />
              <div className="skeleton h-52 rounded-3xl" />
            </div>
          </div>
        }
      >
        <CitizenDashboardContent searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}
