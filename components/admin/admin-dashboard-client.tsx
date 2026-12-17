"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Building2,
  Check,
  CircleCheck,
  CircleHelp,
  ClipboardList,
  Clock,
  ExternalLink,
  Filter,
  Flame,
  LoaderCircle,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { adminDeleteComplaint, adminGetIssueHistory, adminUpdateComplaint } from "@/lib/actions/admin";
import { CATEGORY_ICONS, POPULAR_LOCALITIES, PRIORITY_META, STATUS_META } from "@/lib/constants";
import type {
  Category,
  Department,
  IssuePriority,
  IssueStatus,
  IssueWithRelations,
  OfficerWorkloadRow,
  StatusHistoryEntry,
} from "@/lib/types";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { IssuesMap } from "@/components/map/issues-map";
import { StatusBadge } from "@/components/ui/status-badge";
import { StatusHistoryTimeline } from "@/components/issues/status-history-timeline";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert, inputClass } from "@/components/ui/field";
import { PageTransition, TiltCard } from "@/components/ui/motion";

const ALL_STATUSES: IssueStatus[] = ["reported", "acknowledged", "in_progress", "resolved", "rejected"];
const ALL_PRIORITIES: IssuePriority[] = ["critical", "high", "medium", "low"];

export interface AdminDashboardClientProps {
  initialIssues: IssueWithRelations[];
  categories: Category[];
  departments: Department[];
  officers?: OfficerWorkloadRow[];
  avgResolutionDays: number | null;
  isDemo: boolean;
  defaultTab?: "overview" | "complaints";
  initialFilters?: {
    status?: string;
    priority?: string;
    category?: string;
    departmentId?: string;
    ward?: string;
    q?: string;
  };
}

export function AdminDashboardClient({
  initialIssues,
  categories,
  departments,
  officers = [],
  avgResolutionDays,
  isDemo,
  defaultTab = "overview",
  initialFilters,
}: AdminDashboardClientProps) {
  // Local state mirrors server issues so both live DB updates and demo updates reflect immediately across KPIs, charts, map and table
  const [issues, setIssues] = useState<IssueWithRelations[]>(initialIssues);
  const [prevInitial, setPrevInitial] = useState<IssueWithRelations[]>(initialIssues);
  if (initialIssues !== prevInitial) {
    setPrevInitial(initialIssues);
    setIssues(initialIssues);
  }

  const [tab, setTab] = useState<"overview" | "complaints">(defaultTab);

  // Filters
  const [q, setQ] = useState(initialFilters?.q ?? "");
  const [statusFilter, setStatusFilter] = useState<string>(initialFilters?.status ?? "all");
  const [priorityFilter, setPriorityFilter] = useState<string>(initialFilters?.priority ?? "all");
  const [categoryFilter, setCategoryFilter] = useState<string>(initialFilters?.category ?? "all");
  const [deptFilter, setDeptFilter] = useState<string>(initialFilters?.departmentId ?? "all");
  const [wardFilter, setWardFilter] = useState<string>(initialFilters?.ward ?? "all");
  const [sortBy, setSortBy] = useState<"newest" | "priority" | "upvotes">("newest");

  // Map & Drawer selection
  const [selectedMapId, setSelectedMapId] = useState<string | null>(initialIssues[0]?.id ?? null);
  const [editingIssueId, setEditingIssueId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);

  const editingIssue = useMemo(
    () => issues.find((i) => i.id === editingIssueId) ?? null,
    [issues, editingIssueId],
  );

  // Available wards derived dynamically from dataset + popular Bhopal localities
  const localityOptions = useMemo(() => {
    const set = new Set<string>(POPULAR_LOCALITIES.map((l) => l.name));
    for (const item of issues) {
      if (item.ward) set.add(item.ward);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [issues]);

  // Filtered complaints shared across the Bhopal map and management table
  const filteredIssues = useMemo(() => {
    const prioWeight: Record<IssuePriority, number> = { critical: 4, high: 3, medium: 2, low: 1 };
    const list = issues.filter((i) => {
      if (statusFilter !== "all" && i.status !== statusFilter) return false;
      if (priorityFilter !== "all" && i.priority !== priorityFilter) return false;
      if (categoryFilter !== "all" && i.category?.slug !== categoryFilter) return false;
      if (deptFilter !== "all") {
        if (deptFilter === "unassigned" && i.department_id !== null) return false;
        if (deptFilter !== "unassigned" && String(i.department_id) !== deptFilter) return false;
      }
      if (wardFilter !== "all" && (i.ward ?? "").toLowerCase() !== wardFilter.toLowerCase()) return false;
      if (q.trim()) {
        const needle = q.trim().toLowerCase();
        const hay = `${ticketId(i.id)} ${i.title} ${i.description} ${i.ward ?? ""} ${i.address ?? ""} ${i.department?.name ?? ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    if (sortBy === "priority") {
      list.sort((a, b) => prioWeight[b.priority] - prioWeight[a.priority] || b.upvote_count - a.upvote_count);
    } else if (sortBy === "upvotes") {
      list.sort((a, b) => b.upvote_count - a.upvote_count);
    } else {
      list.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
    }
    return list;
  }, [issues, statusFilter, priorityFilter, categoryFilter, deptFilter, wardFilter, q, sortBy]);

  // Computed analytics from the live complaints state
  const analytics = useMemo(() => {
    const total = issues.length;
    const byStatus: Record<IssueStatus, number> = {
      reported: 0,
      acknowledged: 0,
      in_progress: 0,
      resolved: 0,
      rejected: 0,
    };
    let urgentOpen = 0;
    let unassignedOpen = 0;

    for (const item of issues) {
      byStatus[item.status] += 1;
      const isOpen = item.status !== "resolved" && item.status !== "rejected";
      if (isOpen && (item.priority === "critical" || item.priority === "high")) urgentOpen += 1;
      if (isOpen && !item.department_id) unassignedOpen += 1;
    }

    const open = byStatus.reported + byStatus.acknowledged + byStatus.in_progress;
    const resolutionRate = total > 0 ? Math.round((byStatus.resolved / total) * 100) : 0;

    // Department workload
    const deptStats = departments.map((d) => {
      const assigned = issues.filter((i) => i.department_id === d.id);
      const deptOpen = assigned.filter((i) => i.status !== "resolved" && i.status !== "rejected").length;
      const deptResolved = assigned.filter((i) => i.status === "resolved").length;
      return { dept: d, total: assigned.length, open: deptOpen, resolved: deptResolved };
    });

    // Category distribution
    const catStats = categories
      .map((c) => ({
        category: c,
        count: issues.filter((i) => i.category_id === c.id || i.category?.slug === c.slug).length,
      }))
      .filter((c) => c.count > 0)
      .sort((a, b) => b.count - a.count);

    // Top Bhopal wards
    const wardMap = new Map<string, { total: number; open: number }>();
    for (const item of issues) {
      const w = item.ward || "Unspecified Ward";
      const prev = wardMap.get(w) ?? { total: 0, open: 0 };
      prev.total += 1;
      if (item.status !== "resolved" && item.status !== "rejected") prev.open += 1;
      wardMap.set(w, prev);
    }
    const topWards = Array.from(wardMap.entries())
      .map(([ward, counts]) => ({ ward, ...counts }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    return {
      total,
      open,
      byStatus,
      urgentOpen,
      unassignedOpen,
      resolutionRate,
      deptStats,
      catStats,
      topWards,
    };
  }, [issues, departments, categories]);

  const hasActiveFilters =
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    categoryFilter !== "all" ||
    deptFilter !== "all" ||
    wardFilter !== "all" ||
    q.trim().length > 0;

  const resetFilters = () => {
    setQ("");
    setStatusFilter("all");
    setPriorityFilter("all");
    setCategoryFilter("all");
    setDeptFilter("all");
    setWardFilter("all");
  };

  const applyLocalPatch = (
    issueId: string,
    patch: {
      status: IssueStatus;
      priority: IssuePriority;
      departmentId: number | null;
      assignedOfficerId?: string | null;
      note?: string;
    },
  ) => {
    const matchedDept = departments.find((d) => d.id === patch.departmentId) ?? null;
    setIssues((prev) =>
      prev.map((item) => {
        if (item.id !== issueId) return item;
        return {
          ...item,
          status: patch.status,
          priority: patch.priority,
          department_id: patch.departmentId,
          department: matchedDept ? { id: matchedDept.id, name: matchedDept.name } : null,
          assigned_officer_id:
            patch.assignedOfficerId !== undefined ? patch.assignedOfficerId : item.assigned_officer_id,
          resolution_note:
            patch.note && (patch.status === "resolved" || patch.status === "rejected")
              ? patch.note
              : item.resolution_note,
          updated_at: new Date().toISOString(),
          resolved_at:
            patch.status === "resolved"
              ? item.resolved_at ?? new Date().toISOString()
              : item.status === "resolved"
                ? null
                : item.resolved_at,
        };
      }),
    );
  };

  const applyLocalDelete = (issueId: string) => {
    setIssues((prev) => prev.filter((item) => item.id !== issueId));
    if (editingIssueId === issueId) setEditingIssueId(null);
  };

  return (
    <PageTransition className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* ==================== Page Header + Mode Switcher ==================== */}
      <div className="glass-dark relative overflow-hidden rounded-3xl p-6 text-[#30151B] sm:p-8">
        <div className="bg-grid-dark pointer-events-none absolute inset-0 opacity-65" />
        <div className="pointer-events-none absolute -top-24 right-16 size-72 rounded-full bg-electric-500/25 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.07)] px-3 py-1 text-xs font-semibold text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]">
                <span className="size-1.5 rounded-full bg-leaf-500" /> BMC Smart-City Command · Bhopal
              </span>
              {analytics.urgentOpen > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPriorityFilter("critical");
                    setStatusFilter("all");
                    setTab("complaints");
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FFF1F3] px-3 py-1 text-xs font-bold text-[#B4233C] ring-1 ring-inset ring-[#B4233C]/28 transition hover:bg-[#F5C8D0]/60"
                >
                  <Flame className="size-3.5" /> {analytics.urgentOpen} urgent open
                </button>
              )}
            </div>
            <h1 className="font-display text-3xl font-extrabold text-[#30151B] sm:text-4xl">
              Municipal Grievance Command Dashboard
            </h1>
            <p className="max-w-2xl text-sm text-[#30151B]">
              Monitor real-time city resolution KPIs across Bhopal&apos;s 85 wards, route citizen complaints to BMC departments, and dispatch field updates.
            </p>
          </div>

          {/* View switcher pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-2xl bg-[rgba(220,38,60,0.07)] p-1.5 ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md">
              <button
                type="button"
                onClick={() => setTab("overview")}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition",
                  tab === "overview"
                    ? "bg-gradient-to-r from-electric-600 to-cyber-500 text-white shadow-sm"
                    : "text-[#30151B] hover:text-[#B4233C]",
                )}
              >
                <BarChart3 className="size-4" /> Analytics &amp; Map
              </button>
              <button
                type="button"
                onClick={() => setTab("complaints")}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition",
                  tab === "complaints"
                    ? "bg-gradient-to-r from-electric-600 to-cyber-500 text-white shadow-sm"
                    : "text-[#30151B] hover:text-[#B4233C]",
                )}
              >
                <ClipboardList className="size-4" /> Complaint Queue
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-mono text-xs",
                    tab === "complaints" ? "bg-white/20 text-white" : "bg-[rgba(220,38,60,0.07)] text-[#30151B]",
                  )}
                >
                  {filteredIssues.length}
                </span>
              </button>
            </div>

            <span className="hidden sm:inline-flex">
              <ButtonLink href="/admin/issues" variant="light" size="md">
                Full Queue <ArrowUpRight className="size-4" />
              </ButtonLink>
            </span>
          </div>
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between gap-3">
          <Alert tone={banner.tone} className="flex-1">
            {banner.text}
          </Alert>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="rounded-lg p-2 text-[#765B62] hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]"
            aria-label="Dismiss notification"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* ==================== KPI Summary Cards ==================== */}
      <section aria-label="Key municipal indicators" className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <KpiCard
          label="Total dockets"
          value={analytics.total}
          sub="All Bhopal filings"
          icon={ClipboardList}
          tone="ink"
          onClick={() => {
            resetFilters();
            setTab("complaints");
          }}
        />
        <KpiCard
          label="Open backlog"
          value={analytics.open}
          sub={`${analytics.byStatus.reported} awaiting review`}
          icon={Clock}
          tone="sky"
          onClick={() => {
            resetFilters();
            setStatusFilter("reported");
            setTab("complaints");
          }}
        />
        <KpiCard
          label="Critical / High"
          value={analytics.urgentOpen}
          sub="Open high-severity"
          icon={AlertTriangle}
          tone="rose"
          onClick={() => {
            resetFilters();
            setPriorityFilter("critical");
            setTab("complaints");
          }}
        />
        <KpiCard
          label="Resolved"
          value={analytics.byStatus.resolved}
          sub={`${analytics.resolutionRate}% closure rate`}
          icon={CircleCheck}
          tone="leaf"
          onClick={() => {
            resetFilters();
            setStatusFilter("resolved");
            setTab("complaints");
          }}
        />
        <KpiCard
          label="Avg. turnaround"
          value={avgResolutionDays !== null ? `${avgResolutionDays}d` : "2.8d"}
          sub="Report to verified fix"
          icon={Sparkles}
          tone="saffron"
          className="col-span-2 lg:col-span-1"
        />
      </section>

      {/* ==================== OVERVIEW TAB (Charts + Live Bhopal Map) ==================== */}
      {tab === "overview" && (
        <div className="space-y-8">
          {/* Status Pipeline Breakdown + Department Workload */}
          <div className="grid gap-6 lg:grid-cols-[1fr_1.25fr]">
            {/* Pipeline breakdown */}
            <section className="glass-civic flex flex-col justify-between rounded-3xl p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-[#30151B]">Resolution pipeline</h2>
                  <span className="font-mono text-xs font-semibold text-[#765B62]">{analytics.total} total</span>
                </div>
                <p className="mt-1 text-xs text-[#765B62]">Click any stage to filter the complaint management queue.</p>

                {/* Stacked bar */}
                <div className="mt-5 flex h-3.5 w-full overflow-hidden rounded-full bg-[#FFF1F3]">
                  {ALL_STATUSES.map((st) => {
                    const count = analytics.byStatus[st];
                    if (count === 0 || analytics.total === 0) return null;
                    const pct = (count / analytics.total) * 100;
                    return (
                      <div
                        key={st}
                        style={{ width: `${pct}%`, backgroundColor: STATUS_META[st].hex }}
                        title={`${STATUS_META[st].label}: ${count}`}
                        className="h-full transition-all duration-500"
                      />
                    );
                  })}
                </div>

                <ul className="mt-5 space-y-2.5">
                  {ALL_STATUSES.map((st) => {
                    const count = analytics.byStatus[st];
                    const pct = analytics.total > 0 ? Math.round((count / analytics.total) * 100) : 0;
                    return (
                      <li key={st}>
                        <button
                          type="button"
                          onClick={() => {
                            setStatusFilter(st);
                            setTab("complaints");
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[rgba(220,38,60,0.07)]"
                        >
                          <span className="flex items-center gap-2.5 font-semibold text-[#30151B]">
                            <span className="size-2.5 rounded-full" style={{ backgroundColor: STATUS_META[st].hex }} />
                            {STATUS_META[st].label}
                          </span>
                          <span className="flex items-center gap-3">
                            <span className="text-xs text-[#765B62]">{pct}%</span>
                            <span className="w-8 rounded-lg bg-[#FFF1F3]/85 py-0.5 text-center font-mono text-xs font-bold text-[#30151B]">
                              {count}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="mt-6 flex items-center justify-between rounded-2xl bg-[#FFF1F3] px-4 py-3.5 text-xs text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
                <span>
                  Unassigned open dockets:{" "}
                  <strong className="font-mono text-[#B4233C]">{analytics.unassignedOpen}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    resetFilters();
                    setDeptFilter("unassigned");
                    setTab("complaints");
                  }}
                  className="font-semibold text-[#B4233C] hover:underline"
                >
                  Assign now &rarr;
                </button>
              </div>
            </section>

            {/* BMC Department Workload Chart */}
            <section className="glass-civic rounded-3xl p-6 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#30151B]">BMC department workload</h2>
                  <p className="mt-0.5 text-xs text-[#765B62]">
                    Open vs. resolved dockets across Bhopal Municipal Corporation wings
                  </p>
                </div>
                <span className="inline-flex items-center gap-3 text-xs font-medium text-[#765B62]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-saffron-500" /> Open
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-leaf-500" /> Resolved
                  </span>
                </span>
              </div>

              <div className="mt-5 space-y-3.5">
                {analytics.deptStats.map(({ dept, total, open, resolved }) => {
                  const maxTotal = Math.max(1, ...analytics.deptStats.map((d) => d.total));
                  const openWidth = (open / maxTotal) * 100;
                  const resolvedWidth = (resolved / maxTotal) * 100;
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => {
                        resetFilters();
                        setDeptFilter(String(dept.id));
                        setTab("complaints");
                      }}
                      className="group block w-full rounded-xl p-2 text-left transition hover:bg-[rgba(220,38,60,0.07)]"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#30151B] group-hover:text-[#B4233C]">{dept.name}</span>
                        <span className="font-mono text-[#765B62]">
                          <strong className="text-[#30151B]">{open}</strong> open · {resolved} fixed ({total})
                        </span>
                      </div>
                      <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#FFF1F3]">
                        {open > 0 && (
                          <div
                            style={{ width: `${openWidth}%` }}
                            className="h-full bg-saffron-500 transition-all duration-500"
                          />
                        )}
                        {resolved > 0 && (
                          <div
                            style={{ width: `${resolvedWidth}%` }}
                            className="h-full bg-leaf-500 transition-all duration-500"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Category & Locality Distribution */}
          <div className="grid gap-6 md:grid-cols-2">
            <section className="glass-civic rounded-3xl p-6 sm:p-7">
              <h2 className="font-display text-lg font-bold text-[#30151B]">Complaints by civic category</h2>
              <p className="mt-0.5 text-xs text-[#765B62]">Tap any category to inspect matching tickets</p>
              <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {analytics.catStats.map(({ category, count }) => {
                  const Icon = CATEGORY_ICONS[category.slug] ?? CircleHelp;
                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => {
                        resetFilters();
                        setCategoryFilter(category.slug);
                        setTab("complaints");
                      }}
                      className="flex items-center justify-between rounded-2xl bg-[#FFF1F3]/85 p-3.5 text-left ring-1 ring-inset ring-[rgba(180,35,60,0.16)] transition hover:bg-[#FFF1F3] hover:ring-[#B4233C]/50"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="grid size-8 shrink-0 place-items-center rounded-xl text-white"
                          style={{ backgroundColor: category.color ?? "#12203a" }}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="truncate text-xs font-bold text-[#30151B]">{category.name}</span>
                      </span>
                      <span className="ml-2 rounded-lg bg-white/75 px-2 py-0.5 font-mono text-xs font-bold text-[#30151B] shadow-sm">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="glass-civic rounded-3xl p-6 sm:p-7">
              <h2 className="font-display text-lg font-bold text-[#30151B]">Hotspot localities in Bhopal</h2>
              <p className="mt-0.5 text-xs text-[#765B62]">Wards &amp; neighbourhoods with the highest complaint volume</p>
              <ul className="mt-5 divide-y divide-[rgba(180,35,60,0.16)]">
                {analytics.topWards.map((w) => (
                  <li key={w.ward}>
                    <button
                      type="button"
                      onClick={() => {
                        resetFilters();
                        setWardFilter(w.ward);
                        setTab("complaints");
                      }}
                      className="flex w-full items-center justify-between py-2.5 text-left text-sm transition hover:text-amber-800"
                    >
                      <span className="inline-flex items-center gap-2 font-semibold text-[#30151B]">
                        <MapPin className="size-4 text-saffron-500" />
                        {w.ward}
                      </span>
                      <span className="flex items-center gap-2 text-xs">
                        <span className="rounded-full bg-amber-50/90 px-2.5 py-0.5 font-semibold text-amber-800">
                          {w.open} open
                        </span>
                        <span className="font-mono text-[#765B62]">{w.total} total</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Interactive Bhopal Municipal Map */}
          <section className="glass-civic overflow-hidden rounded-3xl">
            <div className="flex flex-col justify-between gap-3 border-b border-[rgba(180,35,60,0.16)] p-6 sm:flex-row sm:items-center">
              <div>
                <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[#30151B]">
                  <MapIcon className="size-5 text-saffron-500" /> Live Bhopal Operations Map
                </h2>
                <p className="text-xs text-[#765B62]">
                  Showing {filteredIssues.length} complaint pins across Bhopal. Click any pin or card to dispatch updates.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(["all", "reported", "acknowledged", "in_progress", "resolved"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold transition",
                      statusFilter === s
                        ? "bg-[#B4233C] text-white"
                        : "bg-white/90 text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] hover:bg-[rgba(220,38,60,0.07)]",
                    )}
                  >
                    {s === "all" ? "All pins" : STATUS_META[s].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem]">
              <div className="relative h-[26rem] sm:h-[32rem]">
                <IssuesMap
                  issues={filteredIssues}
                  selectedId={selectedMapId}
                  onSelect={(id) => {
                    setSelectedMapId(id);
                  }}
                />
              </div>

              {/* Quick map inspector */}
              <div className="flex max-h-[32rem] flex-col divide-y divide-[rgba(180,35,60,0.16)] overflow-y-auto border-t border-[rgba(180,35,60,0.16)] lg:border-t-0 lg:border-l">
                {filteredIssues.slice(0, 12).map((item) => {
                  const active = item.id === selectedMapId;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedMapId(item.id)}
                      className={cn(
                        "cursor-pointer space-y-2 p-4 transition",
                        active ? "bg-amber-50/90" : "hover:bg-[rgba(220,38,60,0.07)]",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#765B62]">{ticketId(item.id)}</span>
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="text-sm leading-snug font-bold text-[#30151B]">{item.title}</p>
                      <div className="flex items-center justify-between text-xs text-[#765B62]">
                        <span className="truncate">{item.ward || item.address || "Bhopal"}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingIssueId(item.id);
                          }}
                          className="shrink-0 font-semibold text-amber-800 hover:underline"
                        >
                          Manage &rarr;
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================== COMPLAINTS MANAGEMENT QUEUE ==================== */}
      <section aria-label="Citizen complaint management" className="space-y-5">
        {tab === "overview" && (
          <div className="flex items-center justify-between pt-2">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#30151B]">Citizen complaint queue</h2>
              <p className="text-xs text-[#765B62]">
                Filter, assign BMC departments, adjust priority or update status directly below.
              </p>
            </div>
          </div>
        )}

        {/* Filter bar */}
        <div className="glass-civic space-y-4 rounded-3xl p-5">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1.5fr_repeat(4,minmax(0,1fr))]">
            <div className="relative md:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#765B62]" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search docket ID, title, locality…"
                className="h-11 w-full rounded-xl bg-[#FFF1F3]/85 pr-3 pl-10 text-sm text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] placeholder:text-[#765B62] focus:bg-white/75 focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-11 rounded-xl bg-[#FFF1F3]/85 px-3 text-sm font-medium text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by BMC department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="h-11 rounded-xl bg-[#FFF1F3]/85 px-3 text-sm font-medium text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
            >
              <option value="all">All BMC departments</option>
              <option value="unassigned">Unassigned only</option>
              {departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Bhopal location"
              value={wardFilter}
              onChange={(e) => setWardFilter(e.target.value)}
              className="h-11 rounded-xl bg-[#FFF1F3]/85 px-3 text-sm font-medium text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
            >
              <option value="all">All Bhopal locations</option>
              {localityOptions.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-11 rounded-xl bg-[#FFF1F3]/85 px-3 text-sm font-medium text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
            >
              <option value="all">All priorities</option>
              {ALL_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_META[p].label} priority
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-[#765B62]">
                <Filter className="size-3.5" /> Status:
              </span>
              {(["all", ...ALL_STATUSES] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                    statusFilter === s
                      ? "bg-[#B4233C] text-white shadow-sm"
                      : "bg-white/90 text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] hover:bg-[rgba(220,38,60,0.07)]",
                  )}
                >
                  {s === "all" ? `All (${issues.length})` : `${STATUS_META[s].label} (${analytics.byStatus[s]})`}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Sort complaints"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "newest" | "priority" | "upvotes")}
                className="h-9 rounded-xl bg-white/90 px-3 text-xs font-semibold text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]"
              >
                <option value="newest">Sort: Newest</option>
                <option value="priority">Sort: Highest priority</option>
                <option value="upvotes">Sort: Most upvoted</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#B4233C] hover:bg-[#FFF1F3]"
                >
                  <X className="size-3.5" /> Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Management Table */}
        {filteredIssues.length === 0 ? (
          <div className="rounded-3xl bg-white/75 p-14 text-center shadow-soft ring-1 ring-[rgba(180,35,60,0.16)]">
            <p className="font-display text-lg font-bold text-[#30151B]">No complaints match your current filters</p>
            <p className="mt-1 text-sm text-[#765B62]">Adjust the status, department or locality filter above.</p>
            <Button type="button" variant="secondary" size="sm" className="mt-4" onClick={resetFilters}>
              Reset all filters
            </Button>
          </div>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-3xl bg-white/75 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] lg:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[rgba(180,35,60,0.16)] bg-[#FFF1F3]/85 text-xs font-bold tracking-wider text-[#765B62] uppercase">
                    <tr>
                      <th className="px-5 py-3.5">Docket &amp; Complaint</th>
                      <th className="px-4 py-3.5">Locality</th>
                      <th className="px-4 py-3.5">BMC Department</th>
                      <th className="px-4 py-3.5">Priority</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(180,35,60,0.16)]">
                    {filteredIssues.map((issue) => (
                      <AdminTableRow
                        key={issue.id}
                        issue={issue}
                        departments={departments}
                        onQuickSave={(patch, msg, isErr) => {
                          if (!isErr) applyLocalPatch(issue.id, patch);
                          setBanner({ tone: isErr ? "error" : "success", text: msg });
                        }}
                        onOpenDrawer={() => setEditingIssueId(issue.id)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tablet & Mobile Cards */}
            <div className="grid gap-4 lg:hidden">
              {filteredIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="space-y-3.5 rounded-2xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#B4233C] px-2 py-0.5 font-mono text-xs font-bold text-white">
                        {ticketId(issue.id)}
                      </span>
                      <PriorityPill priority={issue.priority} />
                    </div>
                    <StatusBadge status={issue.status} />
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#765B62]">{issue.category?.name ?? "Civic Issue"}</p>
                    <h3 className="mt-0.5 font-display text-base font-bold text-[#30151B]">{issue.title}</h3>
                    <p className="mt-1 flex items-center gap-1 text-xs text-[#765B62]">
                      <MapPin className="size-3.5 text-saffron-500" /> {issue.ward || issue.address || "Bhopal"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(180,35,60,0.16)] pt-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#30151B]">
                      <Building2 className="size-3.5 text-[#765B62]" />
                      {issue.department?.name ?? "Unassigned"}
                    </span>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/issues/${issue.id}`}
                        className="rounded-xl px-3 py-1.5 font-semibold text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)] hover:bg-[rgba(220,38,60,0.07)]"
                      >
                        View
                      </Link>
                      <button
                        type="button"
                        onClick={() => setEditingIssueId(issue.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#B4233C] px-3.5 py-1.5 font-semibold text-white hover:bg-[#7F1D2D]"
                      >
                        <SlidersHorizontal className="size-3.5" /> Manage
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* ==================== Slide-over Dossier & Action Drawer ==================== */}
      {editingIssue && (
        <ComplaintActionDrawer
          key={`${editingIssue.id}-${editingIssue.updated_at}`}
          issue={editingIssue}
          departments={departments}
          officers={officers}
          isDemo={isDemo}
          onClose={() => setEditingIssueId(null)}
          onSaved={(patch, msg) => {
            applyLocalPatch(editingIssue.id, patch);
            setBanner({ tone: "success", text: msg });
            setEditingIssueId(null);
          }}
          onDeleted={(msg) => {
            applyLocalDelete(editingIssue.id);
            setBanner({ tone: "info", text: msg });
          }}
        />
      )}
    </PageTransition>
  );
}

/* -------------------------------------------------------------------------- */
/* Subcomponents                                                              */
/* -------------------------------------------------------------------------- */

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  onClick,
  className,
}: {
  label: string;
  value: number | string;
  sub: string;
  icon: typeof ClipboardList;
  tone: "ink" | "sky" | "rose" | "leaf" | "saffron";
  onClick?: () => void;
  className?: string;
}) {
  const tones = {
    ink: "bg-[#B4233C] text-white",
    sky: "bg-[rgba(220,38,60,0.07)] text-[#B4233C] ring-1 ring-[#B4233C]/30",
    rose: "bg-[#FFF1F3] text-[#B4233C] ring-1 ring-[#B4233C]/28",
    leaf: "bg-leaf-50 text-leaf-700 ring-1 ring-leaf-200",
    saffron: "bg-amber-50/90 text-amber-800 ring-1 ring-amber-600/25",
  };
  const Wrapper = onClick ? "button" : "div";

  return (
    <TiltCard intensity={6} className={cn("rounded-3xl", className)}>
      <Wrapper
        type={onClick ? "button" : undefined}
        onClick={onClick}
        className={cn(
          "glass-civic flex h-full w-full flex-col justify-between rounded-3xl p-5 text-left transition",
          onClick && "cursor-pointer hover:ring-electric-400/60",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold tracking-wider text-[#765B62] uppercase">{label}</span>
          <span className={cn("grid size-9 place-items-center rounded-xl", tones[tone])}>
            <Icon className="size-4" />
          </span>
        </div>
        <div className="mt-3">
          <p className="font-display text-3xl font-extrabold text-[#30151B]">{value}</p>
          <p className="mt-0.5 text-xs text-[#765B62]">{sub}</p>
        </div>
      </Wrapper>
    </TiltCard>
  );
}

function PriorityPill({ priority }: { priority: IssuePriority }) {
  const styles: Record<IssuePriority, string> = {
    critical: "bg-[#FFF1F3] text-[#B4233C] ring-[#B4233C]/28",
    high: "bg-amber-500/18 text-amber-800 ring-amber-600/25",
    medium: "bg-[rgba(220,38,60,0.07)] text-[#B4233C] ring-[#B4233C]/30",
    low: "bg-[#FFF1F3]/85 text-[#765B62] ring-[rgba(180,35,60,0.16)]",
  };
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset", styles[priority])}>
      {PRIORITY_META[priority].label}
    </span>
  );
}

function AdminTableRow({
  issue,
  departments,
  onQuickSave,
  onOpenDrawer,
}: {
  issue: IssueWithRelations;
  departments: Department[];
  onQuickSave: (
    patch: {
      status: IssueStatus;
      priority: IssuePriority;
      departmentId: number | null;
      assignedOfficerId?: string | null;
    },
    msg: string,
    isErr?: boolean,
  ) => void;
  onOpenDrawer: () => void;
}) {
  const [isPending, startTransition] = useTransition();

  const quickUpdate = (next: {
    status?: IssueStatus;
    priority?: IssuePriority;
    departmentId?: number | null;
  }) => {
    const deptChanged = next.departmentId !== undefined && next.departmentId !== issue.department_id;
    const shouldClearOfficer = deptChanged && Boolean(issue.assigned_officer_id);
    const payload = {
      status: next.status ?? issue.status,
      priority: next.priority ?? issue.priority,
      departmentId: next.departmentId !== undefined ? next.departmentId : issue.department_id,
      ...(shouldClearOfficer ? { assignedOfficerId: null } : {}),
    };

    startTransition(async () => {
      const fd = new FormData();
      fd.set("issueId", issue.id);
      fd.set("status", payload.status);
      fd.set("priority", payload.priority);
      fd.set("departmentId", payload.departmentId ? String(payload.departmentId) : "none");
      if (shouldClearOfficer) {
        fd.set("assignedOfficerId", "none");
      }
      fd.set("note", `Updated via BMC Admin queue (${STATUS_META[payload.status].label})`);
      const res = await adminUpdateComplaint(fd);
      if (res.ok) {
        onQuickSave(
          payload,
          `${ticketId(issue.id)}: ${
            shouldClearOfficer ? "Department updated & previous officer unassigned." : (res.message ?? "Saved")
          }`,
        );
      } else {
        onQuickSave(payload, res.error ?? "Update failed", true);
      }
    });
  };

  return (
    <tr className="group transition hover:bg-[rgba(220,38,60,0.07)]">
      <td className="max-w-xs px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-[#765B62]">{ticketId(issue.id)}</span>
          <span className="text-xs text-[#765B62]">· {issue.category?.name ?? "Civic"}</span>
          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#765B62]">
            <ThumbsUp className="size-3" /> {issue.upvote_count}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenDrawer}
          className="mt-1 line-clamp-1 text-left font-display text-sm font-bold text-[#30151B] hover:text-amber-800"
        >
          {issue.title}
        </button>
        <p className="mt-0.5 text-xs text-[#765B62]">Filed {formatDate(issue.created_at)}</p>
      </td>

      <td className="px-4 py-4 text-xs">
        <p className="font-semibold text-[#30151B]">{issue.ward || "Bhopal"}</p>
        <p className="max-w-40 truncate text-[#765B62]">{issue.address}</p>
      </td>

      <td className="px-4 py-4">
        <select
          aria-label={`Assign department for ${ticketId(issue.id)}`}
          value={issue.department_id ? String(issue.department_id) : "none"}
          disabled={isPending}
          onChange={(e) =>
            quickUpdate({
              departmentId: e.target.value === "none" ? null : Number(e.target.value),
            })
          }
          className="h-9 max-w-48 rounded-xl bg-[#FFF1F3]/85 px-2.5 text-xs font-semibold text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none disabled:opacity-50"
        >
          <option value="none">Unassigned</option>
          {departments.map((d) => (
            <option key={d.id} value={String(d.id)}>
              {d.name}
            </option>
          ))}
        </select>
      </td>

      <td className="px-4 py-4">
        <select
          aria-label={`Set priority for ${ticketId(issue.id)}`}
          value={issue.priority}
          disabled={isPending}
          onChange={(e) => quickUpdate({ priority: e.target.value as IssuePriority })}
          className="h-9 rounded-xl bg-[#FFF1F3]/85 px-2.5 text-xs font-semibold text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none disabled:opacity-50"
        >
          {ALL_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_META[p].label}
            </option>
          ))}
        </select>
      </td>

      <td className="px-4 py-4">
        <select
          aria-label={`Set status for ${ticketId(issue.id)}`}
          value={issue.status}
          disabled={isPending}
          onChange={(e) => quickUpdate({ status: e.target.value as IssueStatus })}
          className="h-9 rounded-xl bg-white/75 px-2.5 text-xs font-bold text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] focus:ring-2 focus:ring-[#B4233C] focus:outline-none disabled:opacity-50"
        >
          {ALL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_META[s].label}
            </option>
          ))}
        </select>
      </td>

      <td className="px-5 py-4 text-right">
        <div className="inline-flex items-center gap-1.5">
          {isPending && <LoaderCircle className="size-4 animate-spin text-saffron-500" />}
          <button
            type="button"
            onClick={onOpenDrawer}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B4233C] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#7F1D2D]"
          >
            <SlidersHorizontal className="size-3.5" /> Dispatch / Note
          </button>
          <Link
            href={`/issues/${issue.id}`}
            title="Open public dossier"
            className="grid size-8 place-items-center rounded-xl text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)] transition hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]"
          >
            <ExternalLink className="size-3.5" />
          </Link>
        </div>
      </td>
    </tr>
  );
}

function ComplaintActionDrawer({
  issue,
  departments,
  officers,
  isDemo,
  onClose,
  onSaved,
  onDeleted,
}: {
  issue: IssueWithRelations;
  departments: Department[];
  officers: OfficerWorkloadRow[];
  isDemo: boolean;
  onClose: () => void;
  onSaved: (
    patch: {
      status: IssueStatus;
      priority: IssuePriority;
      departmentId: number | null;
      assignedOfficerId?: string | null;
      note?: string;
    },
    msg: string,
  ) => void;
  onDeleted: (msg: string) => void;
}) {
  const [status, setStatus] = useState<IssueStatus>(issue.status);
  const [priority, setPriority] = useState<IssuePriority>(issue.priority);
  const [deptId, setDeptId] = useState<string>(issue.department_id ? String(issue.department_id) : "none");
  const [officerId, setOfficerId] = useState<string>(issue.assigned_officer_id ?? "none");
  const [note, setNote] = useState<string>(issue.resolution_note ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [history, setHistory] = useState<StatusHistoryEntry[] | null>(null);
  const [isPending, startTransition] = useTransition();

  const activeOfficers = useMemo(
    () =>
      officers.filter(
        (o) => o.is_active && (deptId === "none" || String(o.department_id) === deptId),
      ),
    [officers, deptId],
  );

  useEffect(() => {
    let active = true;
    adminGetIssueHistory(issue.id).then((res) => {
      if (active && res.ok) setHistory(res.history);
    });
    return () => {
      active = false;
    };
  }, [issue.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("issueId", issue.id);
      fd.set("status", status);
      fd.set("priority", priority);
      fd.set("departmentId", deptId);
      fd.set("assignedOfficerId", officerId);
      fd.set("note", note);

      const res = await adminUpdateComplaint(fd);
      if (!res.ok) {
        setErr(res.error ?? "Could not update complaint.");
        return;
      }
      onSaved(
        {
          status,
          priority,
          departmentId: deptId === "none" ? null : Number(deptId),
          assignedOfficerId: officerId === "none" ? null : officerId,
          note: note.trim() || undefined,
        },
        `${ticketId(issue.id)}: ${res.message ?? "Updated"}`,
      );
    });
  };

  const handleDelete = () => {
    startTransition(async () => {
      const res = await adminDeleteComplaint(issue.id);
      if (!res.ok) {
        setErr(res.error ?? "Could not delete complaint.");
        return;
      }
      onDeleted(`${ticketId(issue.id)} removed.`);
    });
  };

  return (
    <div className="fixed inset-0 z-[1200]" role="dialog" aria-modal="true" aria-label="Manage complaint">
      <button
        type="button"
        aria-label="Close panel"
        onClick={onClose}
        className="absolute inset-0 animate-fade-in bg-[#30151B]/35 backdrop-blur-sm"
      />

      <div className="absolute inset-y-0 right-0 flex w-full max-w-xl animate-slide-in flex-col bg-[#FFF1F3] text-[#30151B] shadow-2xl ring-1 ring-[rgba(180,35,60,0.16)]">
        <div className="tricolor h-1" />
        <div className="flex items-center justify-between border-b border-[rgba(180,35,60,0.16)] bg-white/75 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-[#B4233C] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                {ticketId(issue.id)}
              </span>
              <StatusBadge status={issue.status} />
            </div>
            <p className="mt-1 text-xs text-[#765B62]">Municipal Action &amp; Department Dispatch</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-xl text-[#765B62] hover:bg-[rgba(220,38,60,0.07)]"
            aria-label="Close drawer"
          >
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto p-6">
          {err && <Alert tone="error">{err}</Alert>}

          {/* Complaint summary + mini map */}
          <div className="space-y-3 rounded-2xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)]">
            <p className="text-xs font-bold tracking-wider text-amber-800 uppercase">
              {issue.category?.name ?? "Civic Issue"}
            </p>
            <h2 className="font-display text-xl font-bold text-[#30151B]">{issue.title}</h2>
            <p className="text-sm leading-relaxed text-[#765B62]">{issue.description}</p>

            {issue.photo_url && (
              <div className="overflow-hidden rounded-xl ring-1 ring-[rgba(180,35,60,0.16)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={issue.photo_url}
                  alt={issue.title}
                  className="max-h-52 w-full object-cover"
                />
              </div>
            )}

            <div className="h-44 overflow-hidden rounded-xl ring-1 ring-[rgba(180,35,60,0.16)]">
              <IssuesMap issues={[issue]} selectedId={issue.id} center={[issue.lat, issue.lng]} zoom={15} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#765B62]">
              <span className="inline-flex items-center gap-1 font-medium text-[#30151B]">
                <MapPin className="size-3.5 text-saffron-500" />
                {issue.address || issue.ward || "Bhopal"} ({issue.lat.toFixed(4)}, {issue.lng.toFixed(4)})
              </span>
              <Link
                href={`/issues/${issue.id}`}
                className="font-semibold text-amber-800 hover:underline"
              >
                Public page &rarr;
              </Link>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-4 rounded-2xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)]">
            <div>
              <label className="block text-sm font-semibold text-[#30151B]">Update complaint status</label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ALL_STATUSES.map((s) => {
                  const active = status === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatus(s)}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition",
                        active
                          ? "bg-[#B4233C] text-white ring-2 ring-[#B4233C]"
                          : "bg-white/90 text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] hover:bg-[rgba(220,38,60,0.07)]",
                      )}
                    >
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ backgroundColor: STATUS_META[s].hex }} />
                        {STATUS_META[s].label}
                      </span>
                      {active && <Check className="size-3.5 text-[#B4233C]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="drawer-priority" className="block text-sm font-semibold text-[#30151B]">
                  Severity / Priority
                </label>
                <select
                  id="drawer-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as IssuePriority)}
                  className={inputClass}
                >
                  {ALL_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_META[p].label} priority
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="drawer-dept" className="block text-sm font-semibold text-[#30151B]">
                  Assign BMC Department
                </label>
                <select
                  id="drawer-dept"
                  value={deptId}
                  onChange={(e) => {
                    const nextDept = e.target.value;
                    setDeptId(nextDept);
                    // Clear officer if department becomes Unassigned or no longer matches officer's department
                    if (
                      officerId !== "none" &&
                      (nextDept === "none" ||
                        !officers.some((o) => o.user_id === officerId && String(o.department_id) === nextDept))
                    ) {
                      setOfficerId("none");
                    }
                  }}
                  className={inputClass}
                >
                  <option value="none">Unassigned / Central Desk</option>
                  {departments.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="drawer-officer" className="block text-sm font-semibold text-[#30151B]">
                  Assign Field Officer
                </label>
                <Link href="/admin/officers" className="text-xs font-semibold text-[#B4233C] hover:underline">
                  Manage officers &rarr;
                </Link>
              </div>
              <select
                id="drawer-officer"
                value={officerId}
                onChange={(e) => {
                  const nextOfficerId = e.target.value;
                  setOfficerId(nextOfficerId);
                  // Auto-align complaint department to the selected officer's department
                  if (nextOfficerId !== "none") {
                    const chosen = officers.find((o) => o.user_id === nextOfficerId);
                    if (chosen) setDeptId(String(chosen.department_id));
                  }
                }}
                className={inputClass}
              >
                <option value="none">Unassigned (Department queue only)</option>
                {activeOfficers.map((o) => (
                  <option key={o.user_id} value={o.user_id}>
                    {o.full_name} — {o.designation}
                    {deptId === "none" ? ` · ${o.department_name}` : ""} ({o.pending + o.inProgress} open)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="drawer-note" className="block text-sm font-semibold text-[#30151B]">
                Official timeline / resolution note
              </label>
              <textarea
                id="drawer-note"
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Record field inspection findings, work-order number, or closure verification remarks…"
                className={inputClass}
              />
              <p className="text-[11px] text-[#765B62]">
                Logged publicly in <code className="font-mono">status_history</code> when status changes, and displayed as the official resolution note upon closure.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={isPending}
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#B4233C] ring-1 ring-[#B4233C]/28 transition hover:bg-[#FFF1F3] disabled:opacity-50"
            >
              <Trash2 className="size-3.5" /> Delete spam report
            </button>

            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="md" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="accent" size="md" disabled={isPending}>
                {isPending ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" /> Saving…
                  </>
                ) : (
                  <>
                    <Check className="size-4" /> Save &amp; log update
                  </>
                )}
              </Button>
            </div>
          </div>

          {isDemo && (
            <p className="text-center text-[11px] text-[#765B62]">
              Demo preview: changes update the dashboard and charts immediately in your browser session.
            </p>
          )}

          {/* Complete Chronological Status History inside Admin Drawer */}
          {history === null ? (
            <div className="skeleton h-36 rounded-2xl" />
          ) : (
            <StatusHistoryTimeline history={history} currentStatus={issue.status} compact />
          )}
        </form>
      </div>
    </div>
  );
}
