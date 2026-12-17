"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Compass,
  Filter,
  Inbox,
  Layers,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  BHOPAL_CENTER,
  getWardPriority,
  normalizeWardDisplayName,
  normalizeWardKey,
  STATUS_META,
  WARD_PRIORITY_META,
} from "@/lib/constants";
import type { AdminWardTrackingData, WardPriorityLevel, WardSummaryRow } from "@/lib/types";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { WardMap } from "@/components/map/ward-map";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/field";

const PRIORITY_ORDER: WardPriorityLevel[] = ["critical", "high", "medium", "normal", "clear"];

export function AdminWardsClient({ data }: { data: AdminWardTrackingData }) {
  const [mapMode, setMapMode] = useState<"hotspots" | "pins">("hotspots");
  const [priorityFilter, setPriorityFilter] = useState<"all" | WardPriorityLevel>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQ, setSearchQ] = useState("");
  const [selectedWardKey, setSelectedWardKey] = useState<string | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  // Filter issues by category first (so ward summaries stay accurate when a category filter is chosen)
  const categoryFilteredIssues = useMemo(() => {
    if (categoryFilter === "all") return data.issues;
    return data.issues.filter((i) => i.category?.slug === categoryFilter);
  }, [data.issues, categoryFilter]);

  // Recompute ward summaries when category filter is active; otherwise reuse server-computed summaries
  const baseWardSummaries: WardSummaryRow[] = useMemo(() => {
    if (categoryFilter === "all") return data.wardSummaries;

    const map = new Map<
      string,
      {
        wardName: string;
        total: number;
        reported: number;
        acknowledged: number;
        inProgress: number;
        resolved: number;
        rejected: number;
        latSum: number;
        lngSum: number;
        coordCount: number;
        catName: string | null;
      }
    >();

    for (const issue of categoryFilteredIssues) {
      const key = normalizeWardKey(issue.ward);
      const name = normalizeWardDisplayName(issue.ward);
      let b = map.get(key);
      if (!b) {
        b = {
          wardName: name,
          total: 0,
          reported: 0,
          acknowledged: 0,
          inProgress: 0,
          resolved: 0,
          rejected: 0,
          latSum: 0,
          lngSum: 0,
          coordCount: 0,
          catName: issue.category?.name ?? null,
        };
        map.set(key, b);
      }
      b.total += 1;
      if (issue.status === "reported") b.reported += 1;
      else if (issue.status === "acknowledged") b.acknowledged += 1;
      else if (issue.status === "in_progress") b.inProgress += 1;
      else if (issue.status === "resolved") b.resolved += 1;
      else if (issue.status === "rejected") b.rejected += 1;

      if (Number.isFinite(issue.lat) && Number.isFinite(issue.lng)) {
        b.latSum += issue.lat;
        b.lngSum += issue.lng;
        b.coordCount += 1;
      }
    }

    return Array.from(map.entries())
      .map(([wardKey, b]) => {
        const pending = b.reported + b.acknowledged;
        return {
          wardKey,
          wardName: b.wardName,
          total: b.total,
          pending,
          reported: b.reported,
          acknowledged: b.acknowledged,
          inProgress: b.inProgress,
          resolved: b.resolved,
          rejected: b.rejected,
          resolutionRate: b.total > 0 ? Math.round((b.resolved / b.total) * 100) : 0,
          priority: getWardPriority(pending),
          centerLat: b.coordCount > 0 ? Number((b.latSum / b.coordCount).toFixed(6)) : BHOPAL_CENTER[0],
          centerLng: b.coordCount > 0 ? Number((b.lngSum / b.coordCount).toFixed(6)) : BHOPAL_CENTER[1],
          topCategory: b.catName,
        };
      })
      .sort((a, b) => {
        const rankDiff = WARD_PRIORITY_META[b.priority].rank - WARD_PRIORITY_META[a.priority].rank;
        if (rankDiff !== 0) return rankDiff;
        if (b.pending !== a.pending) return b.pending - a.pending;
        if (b.total !== a.total) return b.total - a.total;
        return a.wardName.localeCompare(b.wardName);
      });
  }, [categoryFilter, categoryFilteredIssues, data.wardSummaries]);

  // Priority tier counts across baseWardSummaries
  const tierCounts = useMemo(() => {
    const counts: Record<WardPriorityLevel, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      normal: 0,
      clear: 0,
    };
    for (const w of baseWardSummaries) {
      counts[w.priority] += 1;
    }
    return counts;
  }, [baseWardSummaries]);

  // Apply priority & text search filters
  const filteredWards = useMemo(() => {
    const needle = searchQ.trim().toLowerCase();
    return baseWardSummaries.filter((w) => {
      if (priorityFilter !== "all" && w.priority !== priorityFilter) return false;
      if (needle && !w.wardName.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [baseWardSummaries, priorityFilter, searchQ]);

  const visibleWardKeys = useMemo(() => new Set(filteredWards.map((w) => w.wardKey)), [filteredWards]);

  // Complaints shown on map (Pins mode) & drill-down
  const mapIssues = useMemo(() => {
    return categoryFilteredIssues.filter((issue) => {
      const key = normalizeWardKey(issue.ward);
      if (selectedWardKey) return key === selectedWardKey;
      return visibleWardKeys.has(key);
    });
  }, [categoryFilteredIssues, selectedWardKey, visibleWardKeys]);

  const selectedWard = useMemo(
    () => baseWardSummaries.find((w) => w.wardKey === selectedWardKey) ?? null,
    [baseWardSummaries, selectedWardKey],
  );

  const selectedWardIssues = useMemo(() => {
    if (!selectedWardKey) return [];
    return categoryFilteredIssues.filter((i) => normalizeWardKey(i.ward) === selectedWardKey);
  }, [categoryFilteredIssues, selectedWardKey]);

  const hasFilters = priorityFilter !== "all" || categoryFilter !== "all" || searchQ.trim().length > 0 || selectedWardKey !== null;

  const resetAll = () => {
    setPriorityFilter("all");
    setCategoryFilter("all");
    setSearchQ("");
    setSelectedWardKey(null);
    setSelectedIssueId(null);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Hero Banner */}
      <section className="glass-dark relative overflow-hidden rounded-3xl p-6 text-[#30151B] sm:p-8">
        <div className="bg-grid-dark pointer-events-none absolute inset-0 opacity-65" />
        <div className="pointer-events-none absolute -top-24 right-8 size-72 rounded-full bg-electric-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-8 size-56 rounded-full bg-cyber-500/20 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/25">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                {data.isLive ? "Live Supabase Telemetry" : "Supabase Not Configured"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.07)] px-3 py-1 text-xs font-medium text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
                <ShieldCheck className="size-3.5 text-[#B4233C]" /> Authorized Admin Only
              </span>
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Ward-wise Complaint Tracking &amp; Map
            </h1>
            <p className="max-w-2xl text-sm text-[#765B62]">
              Monitor pending load across Bhopal localities, prioritize high-pressure hotspots, and inspect ward-level complaint queues in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ButtonLink href="/admin/analytics" variant="light" size="sm">
              Analytics Dashboard <ArrowUpRight className="size-4" />
            </ButtonLink>
            <ButtonLink href="/admin/issues" variant="ghost" size="sm" className="text-[#30151B] hover:bg-[rgba(220,38,60,0.07)]">
              Manage Queue
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* Transparent Data-Source Disclosure */}
      <Alert tone="info">
        <strong>Locality-based ward grouping:</strong> Wards are grouped directly from reported{" "}
        <code className="rounded bg-white/75 px-1.5 py-0.5 font-mono text-xs">issues.ward</code> labels and mapped using real complaint coordinates (<code className="font-mono text-xs">lat</code> / <code className="font-mono text-xs">lng</code>). Official BMC polygon boundaries can be connected later without changing existing complaints.
      </Alert>

      {/* Priority Summary Strip (Click to filter) */}
      <section aria-label="Ward priority tiers" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {PRIORITY_ORDER.map((level) => {
          const meta = WARD_PRIORITY_META[level];
          const active = priorityFilter === level;
          return (
            <button
              key={level}
              type="button"
              onClick={() => setPriorityFilter(active ? "all" : level)}
              aria-pressed={active}
              className={cn(
                "flex flex-col justify-between rounded-2xl bg-white/75 p-4 text-left shadow-soft ring-1 transition",
                active
                  ? "ring-2 ring-[#B4233C] bg-[rgba(220,38,60,0.07)]"
                  : "ring-[rgba(180,35,60,0.16)] hover:ring-[rgba(180,35,60,0.16)]",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold", meta.badge)}>
                  <span className={cn("size-1.5 rounded-full", meta.dot)} />
                  {meta.label}
                </span>
                <span className="font-display text-2xl font-extrabold text-[#30151B]">
                  {tierCounts[level]}
                </span>
              </div>
              <p className="mt-2 text-[11px] font-medium text-[#765B62]">
                {meta.threshold} · {tierCounts[level] === 1 ? "1 ward" : `${tierCounts[level]} wards`}
              </p>
            </button>
          );
        })}
      </section>

      {/* Filters & Map Mode Bar */}
      <section className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#765B62]" />
              <input
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search ward or locality…"
                aria-label="Search ward or locality"
                className="h-10 w-full rounded-xl bg-[#FFF1F3]/85 pr-3 pl-9 text-xs text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:bg-white/75 focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="size-4 shrink-0 text-[#765B62]" />
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-10 rounded-xl bg-[#FFF1F3]/85 px-3 text-xs font-semibold text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:bg-white/75 focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
              >
                <option value="all">All categories</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {hasFilters && (
              <Button type="button" variant="secondary" size="sm" onClick={resetAll} className="h-10">
                <RotateCcw className="size-3.5" /> Reset
              </Button>
            )}
          </div>

          {/* Map Layer Mode Switcher */}
          <div
            role="group"
            aria-label="Map visualization mode"
            className="inline-flex rounded-xl bg-[#FFF1F3] p-1"
          >
            <button
              type="button"
              onClick={() => setMapMode("hotspots")}
              className={cn(
                "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-initial",
                mapMode === "hotspots" ? "bg-[#B4233C] text-white shadow-sm" : "text-[#765B62] hover:text-[#30151B]",
              )}
            >
              <Layers className="size-3.5" /> Ward Hotspots
            </button>
            <button
              type="button"
              onClick={() => setMapMode("pins")}
              className={cn(
                "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-initial",
                mapMode === "pins" ? "bg-[#B4233C] text-white shadow-sm" : "text-[#765B62] hover:text-[#30151B]",
              )}
            >
              <MapPin className="size-3.5" /> Complaint Pins ({mapIssues.length})
            </button>
          </div>
        </div>
      </section>

      {/* Main Map + Priority Leaderboard Split */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Interactive Leaflet Ward Map */}
        <div className="relative h-[26rem] overflow-hidden rounded-3xl bg-white/75 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:h-[32rem] lg:col-span-7 lg:h-[36rem]">
          <WardMap
            mode={mapMode}
            wards={filteredWards}
            issues={mapIssues}
            selectedWardKey={selectedWardKey}
            selectedIssueId={selectedIssueId}
            onSelectWard={(key) => setSelectedWardKey((prev) => (prev === key ? null : key))}
            onSelectIssue={setSelectedIssueId}
          />

          {/* Floating Legend */}
          <div className="pointer-events-none absolute top-3 right-3 z-[400] hidden flex-wrap items-center gap-2 rounded-2xl bg-white/90 backdrop-blur-md px-3 py-2 text-[11px] font-semibold text-[#30151B] shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur sm:flex">
            {mapMode === "hotspots"
              ? PRIORITY_ORDER.map((lvl) => (
                  <span key={lvl} className="inline-flex items-center gap-1">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: WARD_PRIORITY_META[lvl].hex }}
                    />
                    {WARD_PRIORITY_META[lvl].label}
                  </span>
                ))
              : (["reported", "acknowledged", "in_progress", "resolved", "rejected"] as const).map((st) => (
                  <span key={st} className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: STATUS_META[st].hex }} />
                    {STATUS_META[st].label}
                  </span>
                ))}
          </div>

          {selectedWard && (
            <div className="absolute bottom-3 left-3 right-3 z-[400] flex items-center justify-between gap-3 rounded-2xl bg-white/95 backdrop-blur-md px-4 py-2.5 text-xs text-[#30151B] shadow-lg backdrop-blur sm:right-auto">
              <div className="min-w-0">
                <p className="truncate font-bold">{selectedWard.wardName}</p>
                <p className="text-[11px] text-[#765B62]">
                  {selectedWard.pending} pending · {selectedWard.inProgress} in progress · {selectedWard.resolved} resolved
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWardKey(null)}
                className="shrink-0 rounded-lg bg-[rgba(220,38,60,0.07)] px-2.5 py-1 text-[11px] font-semibold text-[#B4233C] hover:bg-[rgba(220,38,60,0.07)]"
              >
                Show all
              </button>
            </div>
          )}
        </div>

        {/* Ward Leaderboard Rail */}
        <div className="flex max-h-[36rem] flex-col overflow-hidden rounded-3xl bg-white/75 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[rgba(180,35,60,0.16)] px-5 py-4">
            <div className="flex items-center gap-2">
              <Compass className="size-4 text-[#B4233C]" />
              <h2 className="font-display text-base font-bold text-[#30151B]">
                Ward Priority Leaderboard
              </h2>
            </div>
            <span className="rounded-full bg-[#FFF1F3] px-2.5 py-0.5 text-xs font-semibold text-[#30151B]">
              {filteredWards.length} {filteredWards.length === 1 ? "ward" : "wards"}
            </span>
          </div>

          <div className="flex-1 divide-y divide-[rgba(180,35,60,0.16)] overflow-y-auto">
            {filteredWards.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <Inbox className="size-8 text-[#765B62]" />
                <p className="mt-2 text-sm font-semibold text-[#30151B]">No wards match these filters</p>
                <p className="mt-1 text-xs text-[#765B62]">
                  Clear your search or priority filter to view all localities.
                </p>
              </div>
            ) : (
              filteredWards.map((ward, idx) => {
                const meta = WARD_PRIORITY_META[ward.priority];
                const isSelected = selectedWardKey === ward.wardKey;
                return (
                  <button
                    key={ward.wardKey}
                    type="button"
                    onClick={() => setSelectedWardKey(isSelected ? null : ward.wardKey)}
                    className={cn(
                      "w-full space-y-2.5 px-5 py-4 text-left transition",
                      isSelected ? "bg-[rgba(220,38,60,0.10)]" : "hover:bg-[rgba(220,38,60,0.07)]",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#765B62]">#{idx + 1}</span>
                          <span className="truncate text-sm font-bold text-[#30151B]">
                            {ward.wardName}
                          </span>
                        </div>
                        {ward.topCategory && (
                          <p className="mt-0.5 truncate text-[11px] text-[#765B62]">
                            Top issue: {ward.topCategory}
                          </p>
                        )}
                      </div>
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                          meta.badge,
                        )}
                      >
                        <span className={cn("size-1.5 rounded-full", meta.dot)} />
                        {meta.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#FFF1F3]/85 p-2 text-center text-[11px]">
                      <div>
                        <p className="font-bold text-[#30151B]">{ward.total}</p>
                        <p className="text-[#765B62]">Total</p>
                      </div>
                      <div>
                        <p className="font-bold text-amber-800">{ward.pending}</p>
                        <p className="text-[#765B62]">Pending</p>
                      </div>
                      <div>
                        <p className="font-bold text-[#B4233C]">{ward.inProgress}</p>
                        <p className="text-[#765B62]">In Prog.</p>
                      </div>
                      <div>
                        <p className="font-bold text-emerald-700">{ward.resolved}</p>
                        <p className="text-[#765B62]">Resolved</p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Selected Ward Complaint Drill-down */}
      {selectedWard && (
        <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-[#30151B]">
                  Complaints in {selectedWard.wardName}
                </h2>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold",
                    WARD_PRIORITY_META[selectedWard.priority].badge,
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", WARD_PRIORITY_META[selectedWard.priority].dot)} />
                  {WARD_PRIORITY_META[selectedWard.priority].label} ({selectedWard.pending} pending)
                </span>
              </div>
              <p className="mt-1 text-xs text-[#765B62]">
                Showing {selectedWardIssues.length} complaint{selectedWardIssues.length === 1 ? "" : "s"} ·{" "}
                {selectedWard.inProgress} in progress · {selectedWard.resolved} resolved · {selectedWard.rejected} rejected
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedWardKey(null)}>
              Clear ward filter
            </Button>
          </div>

          <div className="mt-4 divide-y divide-[rgba(180,35,60,0.16)] rounded-2xl border border-[rgba(180,35,60,0.16)]">
            {selectedWardIssues.map((issue) => (
              <div
                key={issue.id}
                className="flex flex-col justify-between gap-3 p-4 transition hover:bg-[rgba(220,38,60,0.07)] sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#765B62]">{ticketId(issue.id)}</span>
                    <StatusBadge status={issue.status} />
                    {issue.category && (
                      <span className="text-xs font-medium text-[#765B62]">{issue.category.name}</span>
                    )}
                  </div>
                  <p className="font-semibold text-[#30151B]">{issue.title}</p>
                  <p className="text-xs text-[#765B62]">
                    {issue.department?.name ?? "Unassigned"} · Filed {formatDate(issue.created_at)}
                  </p>
                </div>
                <Link
                  href={`/issues/${issue.id}`}
                  className="inline-flex shrink-0 items-center gap-1 self-start rounded-xl bg-[rgba(220,38,60,0.10)] px-3 py-2 text-xs font-semibold text-[#B4233C] transition hover:bg-[rgba(220,38,60,0.10)] sm:self-center"
                >
                  Open details <ArrowUpRight className="size-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
