"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Filter, LoaderCircle, Search, X } from "lucide-react";
import { POPULAR_LOCALITIES, STATUS_META } from "@/lib/constants";
import type { Category, IssueStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_OPTIONS: { value: "all" | IssueStatus; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "reported", label: STATUS_META.reported.label },
  { value: "acknowledged", label: STATUS_META.acknowledged.label },
  { value: "in_progress", label: STATUS_META.in_progress.label },
  { value: "resolved", label: STATUS_META.resolved.label },
];

export function IssueFiltersBar({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentStatus = params.get("status") ?? "all";
  const currentCat = params.get("category") ?? "all";
  const currentWard = params.get("ward") ?? "all";
  const currentSort = params.get("sort") ?? "newest";
  const [q, setQ] = useState(params.get("q") ?? "");

  const updateParam = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "all" || (k === "sort" && v === "newest")) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  };

  const hasFilters =
    currentStatus !== "all" || currentCat !== "all" || currentWard !== "all" || Boolean(params.get("q"));

  return (
    <div className="glass-civic space-y-4 rounded-3xl p-5">
      <div className="flex flex-col gap-3 lg:flex-row">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParam({ q: q.trim() || null });
          }}
          className="relative flex-1"
        >
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#765B62]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search complaints by title, street or ward in Bhopal…"
            className="h-11 w-full rounded-xl bg-white/90 pr-24 pl-10 text-sm text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] placeholder:text-[#765B62] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
          />
          <button
            type="submit"
            className="absolute top-1.5 right-1.5 h-8 rounded-lg bg-gradient-to-r from-[#B4233C] to-[#E85D75] px-3 text-xs font-semibold text-white transition hover:brightness-110"
          >
            Search
          </button>
        </form>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex">
          <select
            aria-label="Filter by category"
            value={currentCat}
            onChange={(e) => updateParam({ category: e.target.value })}
            className="h-11 rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by locality"
            value={currentWard}
            onChange={(e) => updateParam({ ward: e.target.value })}
            className="h-11 rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
          >
            <option value="all">All Bhopal localities</option>
            {POPULAR_LOCALITIES.map((loc) => (
              <option key={loc.name} value={loc.name}>
                {loc.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort issues"
            value={currentSort}
            onChange={(e) => updateParam({ sort: e.target.value })}
            className="h-11 rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="upvotes">Most upvoted</option>
          </select>
        </div>
      </div>

      {/* Status pill bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-[#765B62]">
            <Filter className="size-3.5" /> Status:
          </span>
          {STATUS_OPTIONS.map((opt) => {
            const active = currentStatus === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateParam({ status: opt.value })}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                  active
                    ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-sm"
                    : "bg-white/75 text-[#765B62] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] hover:text-[#30151B]",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {isPending && <LoaderCircle className="size-4 animate-spin text-[#B4233C]" />}
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                startTransition(() => router.push(pathname));
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#B4233C] transition hover:bg-[#FFF1F3]"
            >
              <X className="size-3.5" /> Reset filters
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
