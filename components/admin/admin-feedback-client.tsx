"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Filter,
  Inbox,
  LoaderCircle,
  MessageSquareHeart,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import type { AdminFeedbackPageData } from "@/lib/types";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert, inputClass } from "@/components/ui/field";

export function AdminFeedbackClient({
  data,
  initialFilters,
}: {
  data: AdminFeedbackPageData;
  initialFilters: {
    department: string;
    rating: string;
    from: string;
    to: string;
  };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [dept, setDept] = useState(initialFilters.department);
  const [rating, setRating] = useState(initialFilters.rating);
  const [from, setFrom] = useState(initialFilters.from);
  const [to, setTo] = useState(initialFilters.to);

  const [prevKey, setPrevKey] = useState(
    `${initialFilters.department}|${initialFilters.rating}|${initialFilters.from}|${initialFilters.to}`,
  );
  const currentKey = `${initialFilters.department}|${initialFilters.rating}|${initialFilters.from}|${initialFilters.to}`;
  if (currentKey !== prevKey) {
    setPrevKey(currentKey);
    setDept(initialFilters.department);
    setRating(initialFilters.rating);
    setFrom(initialFilters.from);
    setTo(initialFilters.to);
  }

  const pushFilters = (next: {
    department?: string;
    rating?: string;
    from?: string;
    to?: string;
    page?: number;
  }) => {
    const d = next.department ?? dept;
    const r = next.rating ?? rating;
    const f = next.from ?? from;
    const t = next.to ?? to;
    const p = next.page ?? 1;

    const qs = new URLSearchParams();
    if (d && d !== "all") qs.set("department", d);
    if (r && r !== "all") qs.set("rating", r);
    if (f) qs.set("from", f);
    if (t) qs.set("to", t);
    if (p > 1) qs.set("page", String(p));

    const url = qs.toString() ? `/admin/feedback?${qs.toString()}` : "/admin/feedback";
    startTransition(() => {
      router.push(url, { scroll: false });
    });
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (from && to && from > to) {
      pushFilters({ from: to, to: from, page: 1 });
      return;
    }
    pushFilters({ page: 1 });
  };

  const handleReset = () => {
    setDept("all");
    setRating("all");
    setFrom("");
    setTo("");
    pushFilters({ department: "all", rating: "all", from: "", to: "", page: 1 });
  };

  const hasFilters = dept !== "all" || rating !== "all" || Boolean(from) || Boolean(to);
  const { summary, items, page, totalPages, totalFiltered } = data;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Hero Banner */}
      <section className="glass-dark relative overflow-hidden rounded-3xl p-6 text-[#30151B] sm:p-8">
        <div className="bg-grid-dark pointer-events-none absolute inset-0 opacity-65" />
        <div className="pointer-events-none absolute -top-24 right-8 size-72 rounded-full bg-amber-50/90 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/25">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                {data.isLive ? "Live Citizen Ratings" : "Supabase Not Configured"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.07)] px-3 py-1 text-xs font-medium text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
                <ShieldCheck className="size-3.5 text-[#B4233C]" /> Authorized Admin Only
              </span>
              {isPending && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-electric-500/20 px-3 py-1 text-xs font-semibold text-[#B4233C]">
                  <LoaderCircle className="size-3.5 animate-spin" /> Filtering…
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Citizen Feedback &amp; Satisfaction
            </h1>
            <p className="max-w-2xl text-sm text-[#765B62]">
              Monitor post-resolution citizen ratings across Bhopal Municipal Corporation departments while keeping citizen identities private.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ButtonLink href="/admin/analytics" variant="light" size="sm">
              Analytics Dashboard <ArrowUpRight className="size-4" />
            </ButtonLink>
            <ButtonLink href="/admin/issues" variant="ghost" size="sm" className="text-[#30151B] hover:bg-[rgba(220,38,60,0.07)]">
              Complaint Queue
            </ButtonLink>
          </div>
        </div>
      </section>

      {data.migrationPending && (
        <Alert tone="warning">
          <strong>Migration required:</strong> Run{" "}
          <code className="break-all rounded bg-white/75 px-1.5 py-0.5 font-mono text-xs">
            supabase/migrations/0005_complaint_feedback.sql
          </code>{" "}
          in your Supabase SQL Editor to enable the <code className="font-mono text-xs">public.complaint_feedback</code> table.
        </Alert>
      )}

      {/* KPI Strip: Total Feedback, Average Rating, 5-Star Ratings, Low Ratings */}
      <section aria-label="Feedback summary metrics" className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Total Feedback</span>
            <MessageSquareHeart className="size-4 text-[#B4233C]" />
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl">
            {summary.totalCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#765B62]">
            {hasFilters ? "Matching active filters" : "Submitted ratings"}
          </p>
        </div>

        <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Average Rating</span>
            <Star className="size-4 fill-amber-400 text-amber-500" />
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl">
            {summary.avgRating !== null ? `${summary.avgRating.toFixed(1)} / 5` : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-[#765B62]">Mean satisfaction score</p>
        </div>

        <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>5-Star Ratings</span>
            <Sparkles className="size-4 text-emerald-700" />
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold text-emerald-700 sm:text-3xl">
            {summary.fiveStarCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#765B62]">
            {summary.totalCount > 0
              ? `${Math.round((summary.fiveStarCount / summary.totalCount) * 100)}% of feedback`
              : "Top satisfaction"}
          </p>
        </div>

        <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Low Ratings (1–2★)</span>
            <AlertTriangle className="size-4 text-[#B4233C]" />
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold text-[#B4233C] sm:text-3xl">
            {summary.lowRatingCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#765B62]">
            {summary.totalCount > 0
              ? `${Math.round((summary.lowRatingCount / summary.totalCount) * 100)}% needs review`
              : "Service follow-ups"}
          </p>
        </div>
      </section>

      {/* Filters Bar */}
      <section aria-label="Feedback filters" className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
        <form onSubmit={handleApply} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#765B62]">Department</span>
            <select
              aria-label="Filter by department"
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              className={cn(inputClass, "h-10 py-1.5 text-xs")}
            >
              <option value="all">All departments</option>
              {data.departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
              <option value="unassigned">Unassigned</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#765B62]">Rating</span>
            <select
              aria-label="Filter by rating"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className={cn(inputClass, "h-10 py-1.5 text-xs")}
            >
              <option value="all">All ratings</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="low">Low Ratings (1–2 Stars)</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#765B62]">From date</span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              aria-label="Filter feedback from date"
              className={cn(inputClass, "h-10 py-1.5 text-xs")}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#765B62]">To date</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-label="Filter feedback to date"
              className={cn(inputClass, "h-10 py-1.5 text-xs")}
            />
          </label>

          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
            <Button type="submit" variant="primary" size="sm" disabled={isPending} className="h-10 flex-1">
              <Filter className="size-3.5" /> Apply
            </Button>
            {hasFilters && (
              <Button type="button" variant="secondary" size="sm" onClick={handleReset} disabled={isPending} className="h-10">
                <RotateCcw className="size-3.5" />
              </Button>
            )}
          </div>
        </form>
      </section>

      {/* Feedback List (Desktop Table + Mobile Cards) */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#30151B]">Submitted Citizen Feedback</h2>
            <p className="text-xs text-[#765B62]">
              Showing {items.length} of {totalFiltered} feedback record{totalFiltered === 1 ? "" : "s"} · Citizen identities anonymized.
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-14 text-center">
            <Inbox className="size-9 text-[#765B62]" />
            <p className="mt-2.5 text-sm font-semibold text-[#30151B]">No feedback matches these filters</p>
            <p className="mt-1 text-xs text-[#765B62]">
              Citizen ratings appear here once resolved complaints are rated by their reporting citizens.
            </p>
            {hasFilters && (
              <Button type="button" variant="secondary" size="sm" onClick={handleReset} className="mt-4">
                <RotateCcw className="size-3.5" /> Reset filters
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="mt-5 hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[rgba(180,35,60,0.16)] text-[11px] font-bold tracking-wider text-[#765B62] uppercase">
                    <th className="py-3 pr-4">Complaint ID</th>
                    <th className="py-3 pr-4">Department</th>
                    <th className="py-3 pr-4">Rating</th>
                    <th className="py-3 pr-4">Comment</th>
                    <th className="py-3 pr-4">Submitted</th>
                    <th className="py-3 text-right">Dossier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(180,35,60,0.16)]">
                  {items.map((row) => (
                    <tr key={row.id} className="transition hover:bg-[rgba(220,38,60,0.07)]">
                      <td className="max-w-[14rem] py-3.5 pr-4">
                        <span className="font-mono text-xs font-bold text-[#30151B]">
                          {ticketId(row.complaint_id)}
                        </span>
                        <p className="truncate text-xs text-[#765B62]">{row.complaint_title}</p>
                      </td>
                      <td className="py-3.5 pr-4 text-xs font-semibold text-[#30151B]">
                        {row.department_name}
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <RatingPill rating={row.rating} />
                      </td>
                      <td className="max-w-md py-3.5 pr-4 text-xs leading-relaxed text-[#30151B]">
                        {row.comment ? row.comment : <span className="text-[#765B62] italic">No comment</span>}
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4 text-xs text-[#765B62]">
                        {formatDate(row.created_at)}
                      </td>
                      <td className="py-3.5 text-right">
                        <Link
                          href={`/issues/${row.complaint_id}`}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#B4233C] transition hover:bg-[rgba(220,38,60,0.10)]"
                        >
                          View <ArrowUpRight className="size-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="mt-4 space-y-3 md:hidden">
              {items.map((row) => (
                <div
                  key={row.id}
                  className="space-y-2.5 rounded-2xl border border-[rgba(180,35,60,0.16)] bg-[rgba(220,38,60,0.07)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#30151B]">
                      {ticketId(row.complaint_id)}
                    </span>
                    <RatingPill rating={row.rating} />
                  </div>
                  <p className="text-sm font-semibold text-[#30151B]">{row.complaint_title}</p>
                  <p className="text-xs font-medium text-[#765B62]">{row.department_name}</p>
                  {row.comment && (
                    <p className="rounded-xl bg-white/75 p-3 text-xs leading-relaxed text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
                      &ldquo;{row.comment}&rdquo;
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-1 text-[11px] text-[#765B62]">
                    <span>{formatDate(row.created_at)}</span>
                    <Link
                      href={`/issues/${row.complaint_id}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#B4233C]"
                    >
                      Open complaint <ArrowUpRight className="size-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-5 flex items-center justify-between border-t border-[rgba(180,35,60,0.16)] pt-4 text-xs">
                <span className="font-medium text-[#765B62]">
                  Page <strong className="text-[#30151B]">{page}</strong> of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1 || isPending}
                    onClick={() => pushFilters({ page: page - 1 })}
                  >
                    <ChevronLeft className="size-4" /> Previous
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={page >= totalPages || isPending}
                    onClick={() => pushFilters({ page: page + 1 })}
                  >
                    Next <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function RatingPill({ rating }: { rating: number }) {
  const tone =
    rating >= 4
      ? "bg-emerald-50/90 text-emerald-700 ring-emerald-600/25"
      : rating === 3
        ? "bg-amber-50/90 text-amber-800 ring-amber-600/25"
        : "bg-[#FFF1F3] text-[#B4233C] ring-[#B4233C]/28";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1", tone)}>
      <Star className="size-3.5 fill-amber-400 text-amber-500" />
      {rating}.0
    </span>
  );
}
