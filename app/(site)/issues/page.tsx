import type { Metadata } from "next";
import { Suspense } from "react";
import { Inbox, Map, Plus, Sparkles } from "lucide-react";
import { getCategories, getIssues } from "@/lib/queries";
import { IssueCard } from "@/components/issues/issue-card";
import { IssueFiltersBar } from "@/components/issues/issue-filters-bar";
import { ButtonLink } from "@/components/ui/button";
import { PageTransition } from "@/components/ui/motion";

export const metadata: Metadata = {
  title: "Browse civic issues",
  description: "Explore reported potholes, sanitation, street light and water supply complaints across Bhopal.",
};

async function IssuesDirectory({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string; ward?: string; q?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const [categories, { issues, isDemo }] = await Promise.all([
    getCategories(),
    getIssues({
      status: sp.status,
      category: sp.category,
      ward: sp.ward,
      q: sp.q,
      signPhotos: true,
      sort: sp.sort === "upvotes" ? "upvotes" : "newest",
    }),
  ]);

  return (
    <div className="space-y-6">
      <IssueFiltersBar categories={categories} />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#765B62]">
        <p>
          Showing <strong className="font-semibold text-[#30151B]">{issues.length}</strong>{" "}
          {issues.length === 1 ? "complaint" : "complaints"}
          {isDemo && " (interactive Bhopal dataset — connect Supabase for live records)"}
        </p>
      </div>

      {issues.length === 0 ? (
        <div className="glass-civic flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-[rgba(220,38,60,0.10)] text-[#B4233C] ring-1 ring-[#B4233C]/30">
            <Inbox className="size-7" />
          </span>
          <h2 className="mt-4 font-display text-xl font-bold text-[#30151B]">No matching complaints found</h2>
          <p className="mt-1 max-w-md text-sm text-[#765B62]">
            For citizen privacy, only complaints you are authorized to view appear here. Sign in to view your reports, adjust your filters, or file a new issue.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <ButtonLink href="/login?next=/issues" variant="secondary" size="md">
              Sign in
            </ButtonLink>
            <ButtonLink href="/issues/new" variant="accent" size="md">
              <Plus className="size-4" /> Report a new issue
            </ButtonLink>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {issues.map((issue) => (
            <IssueCard key={issue.id} issue={issue} showPhoto />
          ))}
        </div>
      )}
    </div>
  );
}

export default function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string; ward?: string; q?: string; sort?: string }>;
}) {
  return (
    <PageTransition>
      <div className="relative overflow-hidden border-b border-[rgba(180,35,60,0.16)] bg-[#FFF7F7] text-[#30151B]">
        <div className="bg-grid-dark mask-fade-b pointer-events-none absolute inset-0 opacity-75" />
        <div className="pointer-events-none absolute -top-24 left-1/3 size-80 rounded-full bg-cyber-500/20 blur-3xl" />

        <div className="relative mx-auto flex max-w-7xl flex-col justify-between gap-5 px-4 py-10 sm:px-6 md:flex-row md:items-end lg:px-8">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.07)] px-3 py-1 text-xs font-semibold text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]">
              <Sparkles className="size-3.5" /> Public Civic Ledger · Bhopal
            </span>
            <h1 className="font-display text-3xl font-extrabold text-[#30151B] sm:text-4xl">All citizen reports</h1>
            <p className="max-w-xl text-sm text-[#30151B]">
              Filter complaints by ward, department category or status, and upvote existing tickets in your neighbourhood.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <ButtonLink href="/map" variant="light" size="md">
              <Map className="size-4" /> 3D / Map view
            </ButtonLink>
            <ButtonLink href="/issues/new" variant="accent" size="md">
              <Plus className="size-4" /> Report issue
            </ButtonLink>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Suspense
          fallback={
            <div className="space-y-6">
              <div className="skeleton h-32 rounded-3xl" />
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="skeleton h-56 rounded-3xl" />
                ))}
              </div>
            </div>
          }
        >
          <IssuesDirectory searchParams={searchParams} />
        </Suspense>
      </div>
    </PageTransition>
  );
}
