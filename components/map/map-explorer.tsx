"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MapPin, Plus, Search, ThumbsUp } from "lucide-react";
import { normalizeWardDisplayName, normalizeWardKey, STATUS_META } from "@/lib/constants";
import type { Category, IssueStatus, IssueWithRelations } from "@/lib/types";
import { cn, ticketId } from "@/lib/utils";
import { IssuesMap } from "@/components/map/issues-map";
import { StatusBadge } from "@/components/ui/status-badge";
import { ButtonLink } from "@/components/ui/button";

export function MapExplorer({ issues, categories }: { issues: IssueWithRelations[]; categories: Category[] }) {
  const [status, setStatus] = useState<"all" | IssueStatus>("all");
  const [catSlug, setCatSlug] = useState<string>("all");
  const [wardKey, setWardKey] = useState<string>("all");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(issues[0]?.id ?? null);

  // Dynamically build ward/locality options from live issues
  const wardOptions = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const item of issues) {
      const key = normalizeWardKey(item.ward);
      const label = normalizeWardDisplayName(item.ward);
      const prev = map.get(key);
      if (prev) prev.count += 1;
      else map.set(key, { label, count: 1 });
    }
    return Array.from(map.entries())
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [issues]);

  const filtered = useMemo(() => {
    return issues.filter((i) => {
      if (status !== "all" && i.status !== status) return false;
      if (catSlug !== "all" && i.category?.slug !== catSlug) return false;
      if (wardKey !== "all" && normalizeWardKey(i.ward) !== wardKey) return false;
      if (q.trim()) {
        const term = q.toLowerCase();
        if (
          !i.title.toLowerCase().includes(term) &&
          !(i.ward ?? "").toLowerCase().includes(term) &&
          !(i.address ?? "").toLowerCase().includes(term)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [issues, status, catSlug, wardKey, q]);

  return (
    <div className="grid gap-5 lg:grid-cols-[24rem_minmax(0,1fr)]">
      {/* Filter + list rail */}
      <div className="glass-civic flex max-h-[42rem] flex-col overflow-hidden rounded-3xl">
        <div className="space-y-3 border-b border-[rgba(180,35,60,0.16)] p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#765B62]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter pins by title or locality…"
              className="h-10 w-full rounded-xl bg-white/90 pr-3 pl-9 text-xs text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] placeholder:text-[#765B62] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <select
              aria-label="Category filter"
              value={catSlug}
              onChange={(e) => setCatSlug(e.target.value)}
              className="h-9 w-full rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
            >
              <option value="all">All categories ({issues.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Ward filter"
              value={wardKey}
              onChange={(e) => setWardKey(e.target.value)}
              className="h-9 w-full rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
            >
              <option value="all">All wards / localities ({wardOptions.length})</option>
              {wardOptions.map((w) => (
                <option key={w.key} value={w.key}>
                  {w.label} ({w.count})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["all", "reported", "acknowledged", "in_progress", "resolved"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
                  status === s
                    ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-sm"
                    : "bg-white/75 text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)] hover:text-[#30151B]",
                )}
              >
                {s === "all" ? "All" : STATUS_META[s].label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 divide-y divide-[rgba(180,35,60,0.16)] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#765B62]">
              {issues.length === 0
                ? "No authorized complaint pins to display. Sign in to view your reports or file a new issue."
                : "No pins match these filters."}
            </div>
          ) : (
            filtered.map((issue) => {
              const active = issue.id === selectedId;
              return (
                <div
                  key={issue.id}
                  onClick={() => setSelectedId(issue.id)}
                  className={cn(
                    "cursor-pointer space-y-1.5 p-4 transition",
                    active ? "bg-[rgba(220,38,60,0.10)]" : "hover:bg-[rgba(220,38,60,0.07)]",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#B4233C]">{ticketId(issue.id)}</span>
                    <StatusBadge status={issue.status} />
                  </div>
                  <p className="text-sm leading-snug font-bold text-[#30151B]">{issue.title}</p>
                  <div className="flex items-center justify-between text-xs text-[#765B62]">
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="size-3 text-[#B4233C]" /> {issue.ward || issue.address || "Bhopal"}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#30151B]">
                      <ThumbsUp className="size-3 text-[#B4233C]" /> {issue.upvote_count}
                    </span>
                  </div>
                  {active && (
                    <Link
                      href={`/issues/${issue.id}`}
                      className="inline-block pt-1 text-xs font-semibold text-[#B4233C] hover:text-[#30151B] hover:underline"
                    >
                      View full timeline &rarr;
                    </Link>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Interactive Leaflet Map */}
      <div className="relative h-[30rem] overflow-hidden rounded-3xl shadow-civic ring-1 ring-[rgba(180,35,60,0.16)] lg:h-[42rem]">
        <IssuesMap issues={filtered} selectedId={selectedId} onSelect={setSelectedId} />

        {/* Map Legend */}
        <div className="pointer-events-none absolute top-3 right-3 z-[400] hidden flex-wrap items-center gap-2.5 rounded-2xl bg-white/90 px-3.5 py-2 text-xs shadow-civic ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md sm:flex">
          {(["reported", "acknowledged", "in_progress", "resolved"] as const).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5 font-medium text-[#30151B]">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: STATUS_META[s].hex }} />
              {STATUS_META[s].label}
            </span>
          ))}
        </div>

        <div className="absolute right-3 bottom-3 z-[400]">
          <ButtonLink href="/issues/new" variant="accent" size="sm">
            <Plus className="size-4" /> Pin a new issue
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
