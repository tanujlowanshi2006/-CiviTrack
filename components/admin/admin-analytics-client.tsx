"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarRange,
  CheckCircle2,
  CircleHelp,
  Clock,
  Compass,
  Filter,
  Inbox,
  Layers,
  LoaderCircle,
  MessageSquareHeart,
  RotateCcw,
  ShieldCheck,
  Star,
  Timer,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react";
import { CATEGORY_ICONS, PRIORITY_META, WARD_PRIORITY_META } from "@/lib/constants";
import type { AdminAnalyticsData } from "@/lib/types";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert, inputClass } from "@/components/ui/field";

type PresetKey = "all" | "7d" | "30d" | "90d" | "6m" | "1y" | "custom";

const PRESETS: Array<{ key: Exclude<PresetKey, "custom">; label: string; days?: number; months?: number }> = [
  { key: "all", label: "All time" },
  { key: "7d", label: "7D", days: 7 },
  { key: "30d", label: "30D", days: 30 },
  { key: "90d", label: "90D", days: 90 },
  { key: "6m", label: "6M", months: 6 },
  { key: "1y", label: "1Y", months: 12 },
];

function formatYmdIst(date: Date): string {
  const ist = new Date(date.getTime() + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getPresetBounds(key: Exclude<PresetKey, "custom">): { from: string | null; to: string | null } {
  if (key === "all") return { from: null, to: null };
  const now = new Date();
  const to = formatYmdIst(now);
  const start = new Date(now);
  const preset = PRESETS.find((p) => p.key === key);
  if (preset?.days) {
    start.setDate(start.getDate() - (preset.days - 1));
  } else if (preset?.months) {
    start.setMonth(start.getMonth() - preset.months);
  }
  return { from: formatYmdIst(start), to };
}

export function AdminAnalyticsClient({
  data,
  activePreset,
}: {
  data: AdminAnalyticsData;
  activePreset: PresetKey;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [fromInput, setFromInput] = useState(data.fromDate ?? "");
  const [toInput, setToInput] = useState(data.toDate ?? "");
  const [prevBounds, setPrevBounds] = useState(`${data.fromDate ?? ""}|${data.toDate ?? ""}`);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);

  const currentBounds = `${data.fromDate ?? ""}|${data.toDate ?? ""}`;
  if (currentBounds !== prevBounds) {
    setPrevBounds(currentBounds);
    setFromInput(data.fromDate ?? "");
    setToInput(data.toDate ?? "");
  }

  const navigateWithRange = (params: { range?: PresetKey; from?: string | null; to?: string | null }) => {
    const qs = new URLSearchParams();
    if (params.range && params.range !== "all") {
      qs.set("range", params.range);
    }
    if (params.from) qs.set("from", params.from);
    if (params.to) qs.set("to", params.to);
    const url = qs.toString() ? `/admin/analytics?${qs.toString()}` : "/admin/analytics";
    startTransition(() => {
      router.push(url, { scroll: false });
    });
  };

  const handlePresetClick = (key: Exclude<PresetKey, "custom">) => {
    if (key === "all") {
      setFromInput("");
      setToInput("");
      navigateWithRange({ range: "all", from: null, to: null });
      return;
    }
    const { from, to } = getPresetBounds(key);
    setFromInput(from ?? "");
    setToInput(to ?? "");
    navigateWithRange({ range: key, from, to });
  };

  const handleCustomApply = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFrom = fromInput.trim() || null;
    const cleanTo = toInput.trim() || null;
    if (!cleanFrom && !cleanTo) {
      navigateWithRange({ range: "all", from: null, to: null });
      return;
    }
    // Swap if user entered from > to
    if (cleanFrom && cleanTo && cleanFrom > cleanTo) {
      navigateWithRange({ range: "custom", from: cleanTo, to: cleanFrom });
      return;
    }
    navigateWithRange({ range: "custom", from: cleanFrom, to: cleanTo });
  };

  const handleReset = () => {
    setFromInput("");
    setToInput("");
    navigateWithRange({ range: "all", from: null, to: null });
  };

  const {
    totals,
    allTimeStats,
    departmentDistribution,
    categoryDistribution,
    monthlyTrends,
    wardSummary,
    officerPerformance,
    feedbackAnalytics,
    slaAnalytics,
    recentComplaints,
  } = data;
  const isFiltered = Boolean(data.fromDate || data.toDate);

  const maxDeptTotal = useMemo(
    () => Math.max(1, ...departmentDistribution.map((d) => d.total)),
    [departmentDistribution],
  );

  const maxCatCount = useMemo(
    () => Math.max(1, ...categoryDistribution.map((c) => c.count)),
    [categoryDistribution],
  );

  const activeMonth = useMemo(() => {
    if (monthlyTrends.length === 0) return null;
    if (selectedMonthKey) {
      const found = monthlyTrends.find((m) => m.key === selectedMonthKey);
      if (found) return found;
    }
    // Default to latest month with activity, or the last month in series
    const latestWithData = [...monthlyTrends].reverse().find((m) => m.total > 0);
    return latestWithData ?? monthlyTrends[monthlyTrends.length - 1];
  }, [monthlyTrends, selectedMonthKey]);

  const maxMonthlyVal = useMemo(
    () => Math.max(4, ...monthlyTrends.map((m) => m.total)),
    [monthlyTrends],
  );

  // SVG donut geometry for Resolution Rate
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedRate = Math.max(0, Math.min(100, totals.resolutionRate));
  const ringOffset = ringCircumference * (1 - clampedRate / 100);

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
              {isPending && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-electric-500/20 px-3 py-1 text-xs font-semibold text-[#B4233C]">
                  <LoaderCircle className="size-3.5 animate-spin" /> Updating…
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Municipal Analytics Dashboard
            </h1>
            <p className="max-w-2xl text-sm text-[#765B62]">
              Real-time performance metrics, department workloads, category breakdown, and monthly resolution trends across Bhopal Municipal Corporation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ButtonLink href="/admin/issues" variant="light" size="sm">
              Manage Queue <ArrowUpRight className="size-4" />
            </ButtonLink>
            <ButtonLink href="/admin" variant="ghost" size="sm" className="text-[#30151B] hover:bg-[rgba(220,38,60,0.07)]">
              Operations Overview
            </ButtonLink>
          </div>
        </div>
      </section>

      {!data.isLive && (
        <Alert tone="warning">
          Supabase is not configured in <code className="font-mono text-xs">.env.local</code>. Connect your Supabase project to view live municipal analytics.
        </Alert>
      )}

      {/* Date Range Filter Bar */}
      <section
        aria-label="Date range filter"
        className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5"
      >
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#765B62] uppercase">
              <CalendarRange className="size-4 text-[#B4233C]" />
              Date Range Filter
              {isFiltered && (
                <span className="rounded-full bg-[rgba(220,38,60,0.10)] px-2.5 py-0.5 text-[11px] font-semibold text-[#B4233C] normal-case">
                  {data.fromDate ?? "Start"} → {data.toDate ?? "Today"}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESETS.map((preset) => {
                const isActive = activePreset === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => handlePresetClick(preset.key)}
                    disabled={isPending}
                    className={cn(
                      "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                      isActive
                        ? "bg-[#B4233C] text-white shadow-sm"
                        : "bg-[#FFF1F3] text-[#30151B] hover:bg-white/[0.12] hover:text-[#30151B]",
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleCustomApply} className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
            <div className="grid flex-1 grid-cols-2 gap-2.5 sm:flex sm:items-end">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold text-[#765B62]">From</span>
                <input
                  type="date"
                  value={fromInput}
                  onChange={(e) => setFromInput(e.target.value)}
                  className={cn(inputClass, "h-10 py-1.5 text-xs")}
                  aria-label="Filter from date"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold text-[#765B62]">To</span>
                <input
                  type="date"
                  value={toInput}
                  onChange={(e) => setToInput(e.target.value)}
                  className={cn(inputClass, "h-10 py-1.5 text-xs")}
                  aria-label="Filter to date"
                />
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" variant="primary" disabled={isPending} className="h-10 flex-1 sm:flex-initial">
                <Filter className="size-3.5" /> Apply
              </Button>
              {isFiltered && (
                <Button type="button" size="sm" variant="secondary" onClick={handleReset} disabled={isPending} className="h-10">
                  <RotateCcw className="size-3.5" /> Reset
                </Button>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* Primary KPI Grid: Total, Pending, In Progress, Resolved, Rejected */}
      <section aria-label="Complaint summary statistics" className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-5">
        <KpiCard
          label="Total Complaints"
          value={totals.total}
          subtext={
            isFiltered
              ? `All-time total: ${allTimeStats.total}`
              : "All filed civic dockets"
          }
          icon={BarChart3}
          accent="from-[#B4233C] to-electric-700"
        />
        <KpiCard
          label="Pending"
          value={totals.pending}
          subtext={`${totals.reported} reported · ${totals.acknowledged} ack`}
          icon={Clock}
          accent="from-amber-500 to-orange-600"
        />
        <KpiCard
          label="In Progress"
          value={totals.inProgress}
          subtext={
            totals.total > 0
              ? `${Math.round((totals.inProgress / totals.total) * 100)}% of selected`
              : "Active field crews"
          }
          icon={TrendingUp}
          accent="from-electric-500 to-cyber-600"
        />
        <KpiCard
          label="Resolved"
          value={totals.resolved}
          subtext={
            totals.avgResolutionDays !== null
              ? `Avg ${totals.avgResolutionDays}d to close`
              : "Completed complaints"
          }
          icon={CheckCircle2}
          accent="from-emerald-500 to-teal-600"
        />
        <div className="col-span-2 lg:col-span-1">
          <KpiCard
            label="Rejected"
            value={totals.rejected}
            subtext={
              totals.total > 0
                ? `${Math.round((totals.rejected / totals.total) * 100)}% of selected`
                : "Closed / invalid"
            }
            icon={XCircle}
            accent="from-rose-500 to-red-600"
          />
        </div>
      </section>

      {/* Monthly Trends Chart + Resolution Rate Gauge */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Monthly Complaint Trends */}
        <div className="flex flex-col rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6 lg:col-span-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-lg font-bold text-[#30151B]">Monthly Complaint Trends</h2>
              <p className="text-xs text-[#765B62]">
                Total complaints filed vs. resolved by month (IST). Click or hover a month to inspect.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-[#30151B]">
                <span className="size-2.5 rounded-sm bg-electric-500" /> Filed
              </span>
              <span className="flex items-center gap-1.5 text-[#30151B]">
                <span className="size-2.5 rounded-sm bg-emerald-500" /> Resolved
              </span>
            </div>
          </div>

          {monthlyTrends.length === 0 ? (
            <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-14 text-center">
              <Inbox className="size-8 text-[#765B62]" />
              <p className="mt-2 text-sm font-semibold text-[#30151B]">No monthly data in this range</p>
            </div>
          ) : (
            <>
              <div className="mt-5 w-full overflow-x-auto pb-1">
                <svg
                  viewBox={`0 0 ${Math.max(420, monthlyTrends.length * 74)} 230`}
                  className="h-56 w-full min-w-[320px]"
                  role="img"
                  aria-label="Monthly complaint trends bar chart"
                >
                  {/* Horizontal gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                    const y = 185 - step * 155;
                    const tickVal = Math.round(maxMonthlyVal * step);
                    return (
                      <g key={step}>
                        <line
                          x1={38}
                          y1={y}
                          x2={Math.max(420, monthlyTrends.length * 74) - 12}
                          y2={y}
                          stroke="rgba(180, 35, 60, 0.14)"
                          strokeDasharray={step === 0 ? undefined : "3 3"}
                        />
                        <text
                          x={30}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-[#765B62] text-[10px] font-medium"
                        >
                          {tickVal}
                        </text>
                      </g>
                    );
                  })}

                  {/* Month columns */}
                  {monthlyTrends.map((point, idx) => {
                    const chartWidth = Math.max(420, monthlyTrends.length * 74) - 56;
                    const slotWidth = chartWidth / monthlyTrends.length;
                    const centerX = 44 + idx * slotWidth + slotWidth / 2;
                    const barW = Math.min(20, Math.max(10, slotWidth * 0.28));
                    const gap = 4;

                    const totalH = Math.max(point.total > 0 ? 6 : 2, (point.total / maxMonthlyVal) * 155);
                    const resolvedH = Math.max(
                      point.resolved > 0 ? 6 : 0,
                      (point.resolved / maxMonthlyVal) * 155,
                    );

                    const isSelected = activeMonth?.key === point.key;

                    return (
                      <g
                        key={point.key}
                        className="cursor-pointer"
                        onClick={() => setSelectedMonthKey(point.key)}
                        onMouseEnter={() => setSelectedMonthKey(point.key)}
                      >
                        {/* Active column highlight */}
                        <rect
                          x={centerX - slotWidth / 2 + 4}
                          y={20}
                          width={Math.max(16, slotWidth - 8)}
                          height={172}
                          rx={10}
                          fill={isSelected ? "rgba(220, 38, 60, 0.07)" : "transparent"}
                        />

                        {/* Total bar */}
                        <rect
                          x={centerX - barW - gap / 2}
                          y={185 - totalH}
                          width={barW}
                          height={totalH}
                          rx={5}
                          className={cn(
                            "transition-all duration-300",
                            isSelected ? "fill-[#B4233C]" : "fill-[#E85D75]",
                          )}
                        />

                        {/* Resolved bar */}
                        <rect
                          x={centerX + gap / 2}
                          y={185 - resolvedH}
                          width={barW}
                          height={resolvedH}
                          rx={5}
                          className={cn(
                            "transition-all duration-300",
                            isSelected ? "fill-emerald-600" : "fill-emerald-500/80",
                          )}
                        />

                        {/* Value label above total */}
                        {point.total > 0 && (
                          <text
                            x={centerX - barW / 2 - gap / 2}
                            y={185 - totalH - 6}
                            textAnchor="middle"
                            className="fill-[#765B62] text-[10px] font-bold"
                          >
                            {point.total}
                          </text>
                        )}

                        {/* X-axis label */}
                        <text
                          x={centerX}
                          y={208}
                          textAnchor="middle"
                          className={cn(
                            "text-[11px]",
                            isSelected ? "fill-[#30151B] font-bold" : "fill-[#765B62] font-medium",
                          )}
                        >
                          {point.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Selected Month Breakdown Strip */}
              {activeMonth && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/90 px-4 py-3 ring-1 ring-[rgba(180,35,60,0.16)]">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-[#B4233C] px-2.5 py-1 text-xs font-bold text-white">
                      {activeMonth.label}
                    </span>
                    <span className="text-xs font-medium text-[#765B62]">Monthly breakdown</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                    <span className="text-[#30151B]">Filed: {activeMonth.total}</span>
                    <span className="text-amber-800">Pending: {activeMonth.pending}</span>
                    <span className="text-[#B4233C]">In Progress: {activeMonth.inProgress}</span>
                    <span className="text-emerald-700">Resolved: {activeMonth.resolved}</span>
                    <span className="text-[#B4233C]">Rejected: {activeMonth.rejected}</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Resolution Rate Percentage Card */}
        <div className="flex flex-col justify-between rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6 lg:col-span-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#30151B]">Resolution Rate</h2>
            <p className="text-xs text-[#765B62]">
              Percentage of filed complaints resolved in the selected window.
            </p>
          </div>

          <div className="my-5 flex flex-col items-center justify-center">
            <div className="relative grid size-36 place-items-center">
              <svg viewBox="0 0 140 140" className="size-36 -rotate-90" aria-hidden="true">
                <circle
                  cx="70"
                  cy="70"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(180, 35, 60, 0.14)"
                  strokeWidth="12"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#resolutionRingGrad)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700"
                />
                <defs>
                  <linearGradient id="resolutionRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#B4233C" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-3xl font-extrabold text-[#30151B]">
                  {totals.resolutionRate}%
                </span>
                <span className="text-[11px] font-semibold text-[#765B62]">
                  {totals.resolved} / {totals.total}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[rgba(180,35,60,0.16)] pt-4 text-xs">
            <StatusShareRow
              label="Pending (Reported + Ack)"
              count={totals.pending}
              total={totals.total}
              barClass="bg-amber-500"
            />
            <StatusShareRow
              label="In Progress"
              count={totals.inProgress}
              total={totals.total}
              barClass="bg-electric-500"
            />
            <StatusShareRow
              label="Resolved"
              count={totals.resolved}
              total={totals.total}
              barClass="bg-emerald-500"
            />
            <StatusShareRow
              label="Rejected"
              count={totals.rejected}
              total={totals.total}
              barClass="bg-rose-500"
            />
          </div>
        </div>
      </section>

      {/* Department-wise & Category-wise Distributions */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Department-wise distribution */}
        <div className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-[rgba(220,38,60,0.10)] text-[#B4233C]">
                <Building2 className="size-4.5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-bold text-[#30151B]">Department-wise Distribution</h2>
                <p className="text-xs text-[#765B62]">Workload and closure rate per BMC department</p>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {departmentDistribution.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#765B62]">No departments found.</p>
            ) : (
              departmentDistribution.map((dept) => {
                const widthPct = Math.round((dept.total / maxDeptTotal) * 100);
                return (
                  <div key={dept.departmentId ?? "unassigned"} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[#30151B]">{dept.name}</span>
                      <div className="flex shrink-0 items-center gap-2 text-[#765B62]">
                        <span className="font-bold text-[#30151B]">{dept.total}</span>
                        <span className="rounded-md bg-emerald-50/90 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          {dept.resolutionRate}% resolved
                        </span>
                      </div>
                    </div>

                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#FFF1F3]">
                      {dept.total > 0 && (
                        <div
                          className="flex h-full overflow-hidden rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(4, widthPct)}%` }}
                        >
                          {dept.resolved > 0 && (
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${(dept.resolved / dept.total) * 100}%` }}
                              title={`Resolved: ${dept.resolved}`}
                            />
                          )}
                          {dept.inProgress > 0 && (
                            <div
                              className="h-full bg-electric-500"
                              style={{ width: `${(dept.inProgress / dept.total) * 100}%` }}
                              title={`In Progress: ${dept.inProgress}`}
                            />
                          )}
                          {dept.pending > 0 && (
                            <div
                              className="h-full bg-amber-400"
                              style={{ width: `${(dept.pending / dept.total) * 100}%` }}
                              title={`Pending: ${dept.pending}`}
                            />
                          )}
                          {dept.rejected > 0 && (
                            <div
                              className="h-full bg-rose-400"
                              style={{ width: `${(dept.rejected / dept.total) * 100}%` }}
                              title={`Rejected: ${dept.rejected}`}
                            />
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#765B62]">
                      <span>Pending: {dept.pending}</span>
                      <span>In Progress: {dept.inProgress}</span>
                      <span>Resolved: {dept.resolved}</span>
                      {dept.rejected > 0 && <span>Rejected: {dept.rejected}</span>}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Category-wise distribution */}
        <div className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-amber-50/90 text-amber-800">
                <Layers className="size-4.5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-bold text-[#30151B]">Category-wise Distribution</h2>
                <p className="text-xs text-[#765B62]">Citizen complaints grouped by civic issue category</p>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-3.5">
            {categoryDistribution.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#765B62]">No categories found.</p>
            ) : (
              categoryDistribution.map((cat) => {
                const Icon = (cat.icon && CATEGORY_ICONS[cat.icon]) || CircleHelp;
                const barWidth = Math.round((cat.count / maxCatCount) * 100);
                const swatch = cat.color || "#3b82f6";

                return (
                  <div key={cat.categoryId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-[#30151B]">
                        <span
                          className="grid size-7 shrink-0 place-items-center rounded-lg text-white"
                          style={{ backgroundColor: swatch }}
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <span className="truncate">{cat.name}</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-bold text-[#30151B]">{cat.count}</span>
                        <span className="w-12 text-right font-medium text-[#765B62]">
                          {cat.sharePercent}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#FFF1F3]">
                      {cat.count > 0 && (
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(4, barWidth)}%`,
                            backgroundColor: swatch,
                          }}
                        />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Ward-wise Complaint Summary */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-cyber-50 text-cyber-600">
              <Compass className="size-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[#30151B]">Ward-wise Complaint Summary</h2>
              <p className="text-xs text-[#765B62]">
                Top localities ranked by pending priority (Pending = Reported + Acknowledged).
              </p>
            </div>
          </div>
          <ButtonLink href="/admin/wards" variant="secondary" size="sm">
            Open Interactive Ward Map <ArrowUpRight className="size-4" />
          </ButtonLink>
        </div>

        {wardSummary.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-10 text-center text-sm text-[#765B62]">
            No ward-level complaints recorded in the selected date range.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="mt-5 hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[rgba(180,35,60,0.16)] text-[11px] font-bold tracking-wider text-[#765B62] uppercase">
                    <th className="py-3 pr-4">Ward / Locality</th>
                    <th className="py-3 pr-4">Priority</th>
                    <th className="py-3 pr-4 text-right">Total</th>
                    <th className="py-3 pr-4 text-right">Pending</th>
                    <th className="py-3 pr-4 text-right">In Progress</th>
                    <th className="py-3 pr-4 text-right">Resolved</th>
                    <th className="py-3 text-right">Resolution %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(180,35,60,0.16)]">
                  {wardSummary.slice(0, 8).map((ward) => {
                    const meta = WARD_PRIORITY_META[ward.priority];
                    return (
                      <tr key={ward.wardKey} className="transition hover:bg-[rgba(220,38,60,0.07)]">
                        <td className="py-3 pr-4 font-semibold text-[#30151B]">{ward.wardName}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                              meta.badge,
                            )}
                          >
                            <span className={cn("size-1.5 rounded-full", meta.dot)} />
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-right font-bold text-[#30151B]">{ward.total}</td>
                        <td className="py-3 pr-4 text-right font-semibold text-amber-800">{ward.pending}</td>
                        <td className="py-3 pr-4 text-right font-semibold text-[#B4233C]">{ward.inProgress}</td>
                        <td className="py-3 pr-4 text-right font-semibold text-emerald-700">{ward.resolved}</td>
                        <td className="py-3 text-right font-semibold text-[#30151B]">{ward.resolutionRate}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="mt-4 space-y-2.5 md:hidden">
              {wardSummary.slice(0, 6).map((ward) => {
                const meta = WARD_PRIORITY_META[ward.priority];
                return (
                  <div
                    key={ward.wardKey}
                    className="rounded-2xl border border-[rgba(180,35,60,0.16)] bg-[rgba(220,38,60,0.07)] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[#30151B]">{ward.wardName}</span>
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
                    <div className="mt-2.5 grid grid-cols-4 gap-1.5 rounded-xl bg-white/75 p-2 text-center text-[11px] ring-1 ring-[rgba(180,35,60,0.16)]">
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
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Officer Workload & Performance Summary */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-[rgba(220,38,60,0.10)] text-[#B4233C]">
              <Users className="size-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[#30151B]">Officer Workload &amp; Performance</h2>
              <p className="text-xs text-[#765B62]">
                Live assignment load, closure rate, and average resolution time by field officer.
              </p>
            </div>
          </div>
          <ButtonLink href="/admin/officers" variant="secondary" size="sm">
            Manage Officers <ArrowUpRight className="size-4" />
          </ButtonLink>
        </div>

        {officerPerformance.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-8 text-center text-sm text-[#765B62]">
            No municipal officers configured yet. Promote registered officers in{" "}
            <Link href="/admin/officers" className="font-semibold text-[#B4233C] underline">
              Officer Management
            </Link>
            .
          </div>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {officerPerformance.slice(0, 6).map((off) => (
              <div
                key={off.user_id}
                className="rounded-2xl border border-[rgba(180,35,60,0.16)] bg-[rgba(220,38,60,0.07)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-bold text-[#30151B]">{off.full_name}</p>
                  <span className="rounded-full bg-emerald-50/90 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                    {off.resolutionRate}%
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-[#765B62]">
                  {off.designation} · {off.department_name}
                </p>
                <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-xl bg-white/75 p-2 text-center text-[11px] ring-1 ring-[rgba(180,35,60,0.16)]">
                  <div>
                    <p className="font-bold text-[#30151B]">{off.assignedTotal}</p>
                    <p className="text-[#765B62]">Total</p>
                  </div>
                  <div>
                    <p className="font-bold text-amber-800">{off.pending}</p>
                    <p className="text-[#765B62]">Pending</p>
                  </div>
                  <div>
                    <p className="font-bold text-[#B4233C]">{off.inProgress}</p>
                    <p className="text-[#765B62]">In Prog.</p>
                  </div>
                  <div>
                    <p className="font-bold text-emerald-700">{off.resolved}</p>
                    <p className="text-[#765B62]">Done</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SLA Compliance, On-Time vs Late & Escalation Trends */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-[#FFF1F3] text-[#B4233C]">
              <Timer className="size-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[#30151B]">
                SLA Compliance &amp; Escalation Trends
              </h2>
              <p className="text-xs text-[#765B62]">
                On-time vs. late resolution performance, department SLA adherence, and monthly escalation volume.
              </p>
            </div>
          </div>
          <ButtonLink href="/admin/sla" variant="secondary" size="sm">
            Open SLA Monitor <ArrowUpRight className="size-4" />
          </ButtonLink>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          {/* SLA Compliance + On-Time vs Late */}
          <div className="space-y-4 rounded-2xl bg-[rgba(220,38,60,0.07)] p-4 ring-1 ring-[rgba(180,35,60,0.16)] lg:col-span-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#765B62]">SLA Compliance Rate</p>
                <p className="mt-1 font-display text-3xl font-extrabold text-[#30151B]">
                  {slaAnalytics.compliancePercent}%
                </p>
                <p className="mt-0.5 text-[11px] text-[#765B62]">
                  {slaAnalytics.activeTotal} active · {slaAnalytics.overdue + slaAnalytics.breached} overdue/breached ·{" "}
                  {slaAnalytics.escalated} escalated
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-1 text-xs">
              <p className="font-bold tracking-wider text-[#765B62] uppercase text-[11px]">
                On-Time vs. Late Resolutions
              </p>
              {slaAnalytics.resolvedOnTime + slaAnalytics.resolvedLate === 0 ? (
                <p className="text-[#765B62]">No resolved complaints in this date range yet.</p>
              ) : (
                <>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/75 ring-1 ring-[rgba(180,35,60,0.16)]">
                    <div
                      className="h-full bg-emerald-500"
                      style={{
                        width: `${Math.round(
                          (slaAnalytics.resolvedOnTime /
                            (slaAnalytics.resolvedOnTime + slaAnalytics.resolvedLate)) *
                            100,
                        )}%`,
                      }}
                      title={`On Time: ${slaAnalytics.resolvedOnTime}`}
                    />
                    <div
                      className="h-full bg-amber-500"
                      style={{
                        width: `${Math.round(
                          (slaAnalytics.resolvedLate /
                            (slaAnalytics.resolvedOnTime + slaAnalytics.resolvedLate)) *
                            100,
                        )}%`,
                      }}
                      title={`Late: ${slaAnalytics.resolvedLate}`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-emerald-700">On Time: {slaAnalytics.resolvedOnTime}</span>
                    <span className="text-amber-800">Resolved Late: {slaAnalytics.resolvedLate}</span>
                  </div>
                </>
              )}
            </div>

            {/* Escalation Trend Mini-Bars */}
            {slaAnalytics.escalationTrends.length > 0 && (
              <div className="space-y-2 border-t border-[rgba(180,35,60,0.16)] pt-3">
                <p className="text-[11px] font-bold tracking-wider text-[#765B62] uppercase">
                  Monthly Escalations
                </p>
                <div className="flex items-end gap-2 pt-1">
                  {(() => {
                    const maxEsc = Math.max(1, ...slaAnalytics.escalationTrends.map((t) => t.count));
                    return slaAnalytics.escalationTrends.slice(-6).map((t) => (
                      <div key={t.key} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-[10px] font-bold text-[#765B62]">{t.count}</span>
                        <div className="flex h-14 w-full items-end rounded-lg bg-white/75 p-1 ring-1 ring-[rgba(180,35,60,0.16)]">
                          <div
                            className="w-full rounded bg-rose-500 transition-all"
                            style={{ height: `${Math.max(t.count > 0 ? 18 : 6, Math.round((t.count / maxEsc) * 100))}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-[#765B62]">{t.label.split(" ")[0]}</span>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            )}
          </div>

          {/* Department-wise SLA Compliance */}
          <div className="space-y-3 lg:col-span-7">
            <h3 className="text-xs font-bold tracking-wider text-[#765B62] uppercase">
              Department-wise SLA Compliance
            </h3>
            {slaAnalytics.departmentCompliance.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-10 text-center text-xs text-[#765B62]">
                No department SLA metrics in this date range.
              </div>
            ) : (
              <div className="space-y-3">
                {slaAnalytics.departmentCompliance.map((d) => (
                  <div key={d.departmentId ?? "unassigned"} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[#30151B]">{d.departmentName}</span>
                      <span className="shrink-0 font-bold text-[#30151B]">
                        {d.compliancePercent}%{" "}
                        <span className="font-normal text-[#765B62]">
                          ({d.overdueOrBreached} overdue)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#FFF1F3]">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          d.compliancePercent >= 80
                            ? "bg-emerald-500"
                            : d.compliancePercent >= 50
                              ? "bg-amber-400"
                              : "bg-rose-500",
                        )}
                        style={{ width: `${d.compliancePercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Citizen Satisfaction & Rating Distribution */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-amber-50/90 text-amber-800">
              <MessageSquareHeart className="size-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[#30151B]">
                Citizen Satisfaction &amp; Rating Distribution
              </h2>
              <p className="text-xs text-[#765B62]">
                Live post-resolution citizen ratings and department-wise satisfaction scores.
              </p>
            </div>
          </div>
          <ButtonLink href="/admin/feedback" variant="secondary" size="sm">
            View All Feedback <ArrowUpRight className="size-4" />
          </ButtonLink>
        </div>

        {feedbackAnalytics.migrationPending ? (
          <div className="mt-4">
            <Alert tone="info">
              Run{" "}
              <code className="break-all rounded bg-white/75 px-1.5 py-0.5 font-mono text-xs">
                supabase/migrations/0005_complaint_feedback.sql
              </code>{" "}
              in Supabase SQL Editor to track live citizen satisfaction ratings.
            </Alert>
          </div>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-12">
            {/* Average Citizen Rating + Distribution Chart */}
            <div className="space-y-4 rounded-2xl bg-[rgba(220,38,60,0.07)] p-4 ring-1 ring-[rgba(180,35,60,0.16)] lg:col-span-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#765B62]">Average Citizen Rating</p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-display text-3xl font-extrabold text-[#30151B]">
                      {feedbackAnalytics.avgRating !== null
                        ? feedbackAnalytics.avgRating.toFixed(1)
                        : "—"}
                    </span>
                    <span className="text-xs font-semibold text-[#765B62]">/ 5.0</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#765B62]">
                    Based on {feedbackAnalytics.totalCount}{" "}
                    {feedbackAnalytics.totalCount === 1 ? "rating" : "ratings"}
                  </p>
                </div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={cn(
                        "size-5",
                        feedbackAnalytics.avgRating !== null && n <= Math.round(feedbackAnalytics.avgRating)
                          ? "fill-amber-400 text-amber-500"
                          : "text-[#765B62]",
                      )}
                    />
                  ))}
                </div>
              </div>

              {/* 5 -> 1 Star Distribution Bars */}
              <div className="space-y-2 pt-2">
                {feedbackAnalytics.distribution.map((row) => (
                  <div key={row.rating} className="flex items-center gap-2.5 text-xs">
                    <span className="flex w-10 shrink-0 items-center gap-1 font-semibold text-[#30151B]">
                      {row.rating}
                      <Star className="size-3 fill-amber-400 text-amber-500" />
                    </span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/75 ring-1 ring-[rgba(180,35,60,0.16)]">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          row.rating >= 4
                            ? "bg-emerald-500"
                            : row.rating === 3
                              ? "bg-amber-400"
                              : "bg-rose-500",
                        )}
                        style={{ width: `${row.percent}%` }}
                      />
                    </div>
                    <span className="w-16 shrink-0 text-right font-semibold text-[#30151B]">
                      {row.count} <span className="font-normal text-[#765B62]">({row.percent}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Department-wise Average Satisfaction */}
            <div className="space-y-3 lg:col-span-7">
              <h3 className="text-xs font-bold tracking-wider text-[#765B62] uppercase">
                Department-wise Average Satisfaction
              </h3>
              {feedbackAnalytics.departmentSatisfaction.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-10 text-center text-xs text-[#765B62]">
                  No department ratings recorded in the selected date range yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {feedbackAnalytics.departmentSatisfaction.map((dept) => {
                    const pct = Math.round((dept.avgRating / 5) * 100);
                    return (
                      <div key={dept.departmentId ?? "unassigned"} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-[#30151B]">{dept.departmentName}</span>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="inline-flex items-center gap-1 font-bold text-[#30151B]">
                              <Star className="size-3.5 fill-amber-400 text-amber-500" />
                              {dept.avgRating.toFixed(1)}
                            </span>
                            <span className="text-[#765B62]">
                              ({dept.count} {dept.count === 1 ? "review" : "reviews"})
                            </span>
                          </div>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#FFF1F3]">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-500",
                              dept.avgRating >= 4
                                ? "bg-emerald-500"
                                : dept.avgRating >= 3
                                  ? "bg-amber-400"
                                  : "bg-rose-500",
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Recent Complaints Table */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-[#30151B]">Recent Complaints</h2>
            <p className="text-xs text-[#765B62]">
              Latest complaints filed{isFiltered ? " in the selected date range" : " across Bhopal"}.
            </p>
          </div>
          <ButtonLink href="/admin/issues" variant="secondary" size="sm">
            Open Full Queue <ArrowUpRight className="size-4" />
          </ButtonLink>
        </div>

        {recentComplaints.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-12 text-center">
            <Inbox className="size-9 text-[#765B62]" />
            <p className="mt-2.5 text-sm font-semibold text-[#30151B]">
              No complaints found for this date range
            </p>
            <p className="mt-1 text-xs text-[#765B62]">
              Try expanding the date range or resetting back to All time.
            </p>
            {isFiltered && (
              <Button type="button" variant="secondary" size="sm" onClick={handleReset} className="mt-4">
                <RotateCcw className="size-3.5" /> Reset date filter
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
                    <th className="py-3 pr-4">Ticket</th>
                    <th className="py-3 pr-4">Complaint & Ward</th>
                    <th className="py-3 pr-4">Category</th>
                    <th className="py-3 pr-4">Department</th>
                    <th className="py-3 pr-4">Priority</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4">Filed</th>
                    <th className="py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(180,35,60,0.16)]">
                  {recentComplaints.map((item) => {
                    const prio = PRIORITY_META[item.priority];
                    return (
                      <tr key={item.id} className="transition hover:bg-[rgba(220,38,60,0.07)]">
                        <td className="py-3.5 pr-4 font-mono text-xs font-bold text-[#30151B]">
                          {ticketId(item.id)}
                        </td>
                        <td className="max-w-xs py-3.5 pr-4">
                          <Link
                            href={`/issues/${item.id}`}
                            className="block truncate font-semibold text-[#30151B] hover:text-[#B4233C]"
                          >
                            {item.title}
                          </Link>
                          <p className="truncate text-xs text-[#765B62]">
                            {item.ward || "Bhopal"}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 text-xs font-medium text-[#30151B]">
                          {item.category?.name ?? "Other"}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-[#765B62]">
                          {item.department?.name ?? "Unassigned"}
                        </td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                              prio.className,
                            )}
                          >
                            {prio.label}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="whitespace-nowrap py-3.5 pr-4 text-xs text-[#765B62]">
                          {formatDate(item.created_at)}
                        </td>
                        <td className="py-3.5 text-right">
                          <Link
                            href={`/issues/${item.id}`}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#B4233C] transition hover:bg-[rgba(220,38,60,0.10)]"
                          >
                            View <ArrowUpRight className="size-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="mt-4 space-y-3 md:hidden">
              {recentComplaints.map((item) => {
                const prio = PRIORITY_META[item.priority];
                return (
                  <Link
                    key={item.id}
                    href={`/issues/${item.id}`}
                    className="block rounded-2xl border border-[rgba(180,35,60,0.16)] bg-[rgba(220,38,60,0.07)] p-4 transition hover:border-[#B4233C]/40 hover:bg-[#FFF1F3]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#765B62]">
                        {ticketId(item.id)}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>
                    <p className="mt-1.5 font-semibold text-[#30151B]">{item.title}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#765B62]">
                      <span>{item.ward || "Bhopal"}</span>
                      <span>·</span>
                      <span>{item.category?.name ?? "Other"}</span>
                      <span>·</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", prio.className)}>
                        {prio.label}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#765B62]">
                      <span className="truncate">{item.department?.name ?? "Unassigned"}</span>
                      <span className="shrink-0">{formatDate(item.created_at)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number;
  subtext: string;
  icon: typeof BarChart3;
  accent: string;
}) {
  return (
    <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#765B62]">{label}</span>
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm",
            accent,
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#30151B] sm:text-3xl">
        {value}
      </p>
      <p className="mt-1 truncate text-[11px] font-medium text-[#765B62]">{subtext}</p>
    </div>
  );
}

function StatusShareRow({
  label,
  count,
  total,
  barClass,
}: {
  label: string;
  count: number;
  total: number;
  barClass: string;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[#765B62]">{label}</span>
        <span className="font-semibold text-[#30151B]">
          {count} <span className="font-normal text-[#765B62]">({pct}%)</span>
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#FFF1F3]">
        <div
          className={cn("h-full rounded-full transition-all duration-500", barClass)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
