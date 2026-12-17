"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Filter,
  Flame,
  History,
  Inbox,
  LoaderCircle,
  Play,
  RotateCcw,
  Save,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Users,
} from "lucide-react";
import { adminTriggerSlaCheck, adminUpdateSlaRule } from "@/lib/actions/sla";
import { PRIORITY_META } from "@/lib/constants";
import { buildSlaRulesMap, computeIssueSla, SLA_STATUS_META } from "@/lib/sla";
import type { AdminSlaPageData, SlaRule } from "@/lib/types";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert, inputClass } from "@/components/ui/field";

export function AdminSlaClient({
  data,
  initialFilters,
}: {
  data: AdminSlaPageData;
  initialFilters: {
    department: string;
    priority: string;
    status: string;
    from: string;
    to: string;
  };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [banner, setBanner] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);

  const [dept, setDept] = useState(initialFilters.department);
  const [priority, setPriority] = useState(initialFilters.priority);
  const [status, setStatus] = useState(initialFilters.status);
  const [from, setFrom] = useState(initialFilters.from);
  const [to, setTo] = useState(initialFilters.to);

  const rulesMap = useMemo(() => buildSlaRulesMap(data.rules), [data.rules]);

  // Compute live SLA state per issue and sort most urgent / breached first
  const enrichedIssues = useMemo(() => {
    const rank: Record<string, number> = {
      breached: 5,
      overdue: 4,
      due_soon: 3,
      on_track: 2,
      resolved_late: 1,
      resolved_on_time: 0,
      closed_rejected: 0,
    };
    return data.issues
      .map((issue) => ({ issue, sla: computeIssueSla(issue, rulesMap) }))
      .sort((a, b) => rank[b.sla.status] - rank[a.sla.status] || a.sla.remainingMs - b.sla.remainingMs);
  }, [data.issues, rulesMap]);

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (dept !== "all") qs.set("department", dept);
    if (priority !== "all") qs.set("priority", priority);
    if (status !== "all") qs.set("status", status);
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    const url = qs.toString() ? `/admin/sla?${qs.toString()}` : "/admin/sla";
    startTransition(() => {
      router.push(url, { scroll: false });
    });
  };

  const resetFilters = () => {
    setDept("all");
    setPriority("all");
    setStatus("all");
    setFrom("");
    setTo("");
    startTransition(() => {
      router.push("/admin/sla", { scroll: false });
    });
  };

  const handleRunSlaCheck = () => {
    setBanner(null);
    startTransition(async () => {
      const res = await adminTriggerSlaCheck();
      if (res.ok) {
        setBanner({ tone: "success", text: res.message ?? "SLA check completed." });
        router.refresh();
      } else {
        setBanner({ tone: "error", text: res.error ?? "SLA check failed." });
      }
    });
  };

  const hasFilters = dept !== "all" || priority !== "all" || status !== "all" || Boolean(from) || Boolean(to);
  const { summary } = data;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Hero Banner */}
      <section className="glass-dark relative overflow-hidden rounded-3xl p-6 text-[#30151B] sm:p-8">
        <div className="bg-grid-dark pointer-events-none absolute inset-0 opacity-65" />
        <div className="pointer-events-none absolute -top-24 right-8 size-72 rounded-full bg-[#FFF1F3] blur-3xl" />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/25">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                {data.isLive ? "Live SLA Engine · Asia/Kolkata (IST)" : "Supabase Not Configured"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.07)] px-3 py-1 text-xs font-medium text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
                <ShieldCheck className="size-3.5 text-[#B4233C]" /> Authorized Admin Only
              </span>
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              SLA &amp; Automatic Escalation Monitor
            </h1>
            <p className="max-w-2xl text-sm text-[#765B62]">
              Configure priority resolution deadlines, monitor active SLA timers, audit automatic escalations, and track department &amp; officer compliance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={isPending || data.migrationPending}
              onClick={handleRunSlaCheck}
            >
              {isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Play className="size-4" />}
              Run SLA Check Now
            </Button>
            <ButtonLink href="/admin/analytics" variant="light" size="sm">
              Analytics <ArrowUpRight className="size-4" />
            </ButtonLink>
          </div>
        </div>
      </section>

      {data.migrationPending && (
        <Alert tone="warning">
          <strong>Migration required:</strong> Run{" "}
          <code className="break-all rounded bg-white/75 px-1.5 py-0.5 font-mono text-xs">
            supabase/migrations/0006_sla_escalation.sql
          </code>{" "}
          in your Supabase SQL Editor to enable persistent SLA deadlines, automatic escalation logs, and `pg_cron` scheduling.
        </Alert>
      )}

      {banner && <Alert tone={banner.tone}>{banner.text}</Alert>}

      {/* 6 Primary SLA KPI Cards */}
      <section aria-label="SLA summary statistics" className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        <SlaKpi label="Active SLAs" value={summary.activeTotal} sub={`${summary.compliancePercent}% compliance`} icon={Timer} tone="text-[#30151B]" />
        <SlaKpi label="On Track" value={summary.onTrack} sub="Within deadline" icon={CheckCircle2} tone="text-emerald-700" />
        <SlaKpi label="Due Soon" value={summary.dueSoon} sub="Nearing deadline" icon={Clock} tone="text-amber-800" />
        <SlaKpi label="Overdue" value={summary.overdue} sub="Past deadline" icon={AlertTriangle} tone="text-orange-700" />
        <SlaKpi label="Breached SLAs" value={summary.breached} sub={`${summary.resolvedLate} resolved late`} icon={AlertOctagon} tone="text-[#B4233C]" />
        <SlaKpi label="Escalated" value={summary.escalated} sub="Senior authority" icon={Flame} tone="text-[#B4233C]" />
      </section>

      {/* Filters Bar */}
      <section aria-label="SLA filters" className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
        <form onSubmit={applyFilters} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#765B62]">Department</span>
            <select value={dept} onChange={(e) => setDept(e.target.value)} className={cn(inputClass, "h-10 py-1.5 text-xs")}>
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
            <span className="text-[11px] font-semibold text-[#765B62]">Priority</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className={cn(inputClass, "h-10 py-1.5 text-xs")}>
              <option value="all">All priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Normal / Low</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#765B62]">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={cn(inputClass, "h-10 py-1.5 text-xs")}>
              <option value="all">All statuses</option>
              <option value="reported">Reported</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#765B62]">From</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={cn(inputClass, "h-10 py-1.5 text-xs")} />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#765B62]">To</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={cn(inputClass, "h-10 py-1.5 text-xs")} />
          </label>

          <div className="flex items-center gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={isPending} className="h-10 flex-1">
              <Filter className="size-3.5" /> Apply
            </Button>
            {hasFilters && (
              <Button type="button" variant="secondary" size="sm" onClick={resetFilters} disabled={isPending} className="h-10">
                <RotateCcw className="size-3.5" />
              </Button>
            )}
          </div>
        </form>
      </section>

      {/* Active & Recent SLA Complaint Queue */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#30151B]">Complaint SLA Status Queue</h2>
            <p className="text-xs text-[#765B62]">
              Sorted by SLA urgency (Breached &amp; Overdue first). Deadlines shown in Asia/Kolkata (IST).
            </p>
          </div>
        </div>

        {enrichedIssues.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-12 text-center">
            <Inbox className="size-9 text-[#765B62]" />
            <p className="mt-2 text-sm font-semibold text-[#30151B]">No complaints match these SLA filters</p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[rgba(180,35,60,0.16)] rounded-2xl border border-[rgba(180,35,60,0.16)]">
            {enrichedIssues.slice(0, 20).map(({ issue, sla }) => {
              const slaMeta = SLA_STATUS_META[sla.status];
              const prio = PRIORITY_META[issue.priority];
              return (
                <div
                  key={issue.id}
                  className={cn(
                    "flex flex-col justify-between gap-3 p-4 transition sm:flex-row sm:items-center",
                    sla.isOverdue ? "bg-[#FFF1F3]" : "hover:bg-[rgba(220,38,60,0.07)]",
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#765B62]">{ticketId(issue.id)}</span>
                      <StatusBadge status={issue.status} />
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold", slaMeta.badge)}>
                        <span className={cn("size-1.5 rounded-full", slaMeta.dot)} />
                        {slaMeta.label}
                      </span>
                      {sla.escalationLevel > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          <ShieldAlert className="size-3" /> Escalated L{sla.escalationLevel}
                        </span>
                      )}
                      <span className={cn("text-xs font-semibold", prio.className)}>{prio.label}</span>
                    </div>
                    <p className="truncate font-semibold text-[#30151B]">{issue.title}</p>
                    <p className="text-xs text-[#765B62]">
                      {issue.department?.name ?? "Unassigned"} · Due {formatDate(sla.dueAt)} ·{" "}
                      <strong className={sla.isOverdue ? "text-[#B4233C]" : "text-[#30151B]"}>{sla.remainingLabel}</strong>
                    </p>
                  </div>

                  <Link
                    href={`/issues/${issue.id}`}
                    className="inline-flex shrink-0 items-center gap-1 self-start rounded-xl bg-[#B4233C] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#7F1D2D] sm:self-center"
                  >
                    Inspect <ArrowUpRight className="size-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Configurable SLA Rules Editor */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-[rgba(220,38,60,0.10)] text-[#B4233C]">
            <Settings2 className="size-4.5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-[#30151B]">SLA Rules &amp; Escalation Configuration</h2>
            <p className="text-xs text-[#765B62]">
              Configure resolution deadlines (hours), due-soon warning thresholds, escalation intervals, and L1–L3 authority tiers per priority. Escalation alerts are sent to all admin accounts in CiviTrack (authority tier labels are recorded for municipal audit tracking).
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {data.rules.map((rule) => (
            <SlaRuleEditorCard
              key={rule.priority}
              rule={rule}
              disabled={data.migrationPending}
              onSaved={(msg) => {
                setBanner({ tone: "success", text: msg });
                router.refresh();
              }}
              onError={(err) => setBanner({ tone: "error", text: err })}
            />
          ))}
        </div>
      </section>

      {/* Department-wise & Officer-wise SLA Performance */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-cyber-50 text-cyber-600">
              <Building2 className="size-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[#30151B]">Department SLA Performance</h2>
              <p className="text-xs text-[#765B62]">On-time compliance &amp; overdue load per department</p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {data.departmentPerformance.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#765B62]">No department SLA data yet.</p>
            ) : (
              data.departmentPerformance.map((d) => (
                <div key={d.departmentId ?? "unassigned"} className="space-y-1.5 rounded-2xl bg-[rgba(220,38,60,0.07)] p-3.5 ring-1 ring-[rgba(180,35,60,0.16)]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-bold text-[#30151B]">{d.departmentName}</span>
                    <span className="rounded-full bg-emerald-50/90 px-2 py-0.5 font-bold text-emerald-700">
                      {d.compliancePercent}% SLA
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#765B62]">
                    <span>Active: {d.active}</span>
                    <span className="text-[#B4233C]">Overdue/Breached: {d.overdueOrBreached}</span>
                    <span className="text-emerald-700">On Time: {d.resolvedOnTime}</span>
                    <span className="text-amber-800">Late: {d.resolvedLate}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-amber-50/90 text-amber-800">
              <Users className="size-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[#30151B]">Officer SLA Performance</h2>
              <p className="text-xs text-[#765B62]">SLA adherence for assigned field officers</p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {data.officerPerformance.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#765B62]">No officer-assigned complaints in this view yet.</p>
            ) : (
              data.officerPerformance.map((o) => (
                <div key={o.officerId} className="space-y-1.5 rounded-2xl bg-[rgba(220,38,60,0.07)] p-3.5 ring-1 ring-[rgba(180,35,60,0.16)]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-bold text-[#30151B]">
                      {o.officerName} <span className="font-normal text-[#765B62]">· {o.departmentName}</span>
                    </span>
                    <span className="rounded-full bg-emerald-50/90 px-2 py-0.5 font-bold text-emerald-700">
                      {o.compliancePercent}% SLA
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#765B62]">
                    <span>Assigned: {o.total}</span>
                    <span className="text-[#B4233C]">Overdue: {o.overdueOrBreached}</span>
                    <span className="text-emerald-700">On Time: {o.resolvedOnTime}</span>
                    <span className="text-amber-800">Late: {o.resolvedLate}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Escalation Audit Log & Scheduler Job History */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-[#FFF1F3] text-[#B4233C]">
              <History className="size-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[#30151B]">Escalation Audit Log</h2>
              <p className="text-xs text-[#765B62]">Immutable record of every automatic SLA escalation</p>
            </div>
          </div>

          {data.escalations.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-10 text-center text-xs text-[#765B62]">
              No escalations recorded yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[rgba(180,35,60,0.16)] rounded-2xl border border-[rgba(180,35,60,0.16)]">
              {data.escalations.map((esc) => (
                <div key={esc.id} className="space-y-1 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        Level {esc.escalation_level}
                      </span>
                      <span className="font-mono font-bold text-[#30151B]">{ticketId(esc.issue_id)}</span>
                      <span className="font-semibold text-[#30151B]">&rarr; {esc.escalated_to_authority}</span>
                    </div>
                    <span className="text-[11px] text-[#765B62]">{formatDate(esc.created_at)}</span>
                  </div>
                  <p className="text-[#765B62]">{esc.reason}</p>
                  <p className="text-[11px] text-[#765B62]">
                    {esc.department_name} · Triggered by {esc.triggered_by}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-[#FFF1F3] text-[#30151B]">
              <Activity className="size-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[#30151B]">Scheduler Job Runs</h2>
              <p className="text-xs text-[#765B62]">Recent `pg_cron` &amp; manual SLA executions</p>
            </div>
          </div>

          {data.jobRuns.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-10 text-center text-xs text-[#765B62]">
              No scheduler executions logged yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.jobRuns.map((run) => (
                <div key={run.id} className="rounded-2xl bg-[rgba(220,38,60,0.07)] p-3 text-xs ring-1 ring-[rgba(180,35,60,0.16)]">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                        run.status === "succeeded"
                          ? "bg-emerald-50/90 text-emerald-700"
                          : run.status === "failed"
                            ? "bg-[#FFF1F3] text-[#B4233C]"
                            : "bg-amber-50/90 text-amber-800",
                      )}
                    >
                      {run.status}
                    </span>
                    <span className="text-[11px] text-[#765B62]">{formatDate(run.started_at)}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#765B62]">
                    {run.triggered_by} · Checked {run.checked_count} · Breached +{run.breached_marked} · Escalated +
                    {run.escalations_created} · Notified +{run.notifications_sent}
                  </p>
                  {run.error_message && (
                    <p className="mt-1 text-[11px] font-medium text-[#B4233C]">{run.error_message}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function SlaKpi({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  sub: string;
  icon: typeof Timer;
  tone: string;
}) {
  return (
    <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)]">
      <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
        <span className="truncate">{label}</span>
        <Icon className={cn("size-4 shrink-0", tone)} />
      </div>
      <p className={cn("mt-2 font-display text-2xl font-extrabold", tone)}>{value}</p>
      <p className="mt-0.5 truncate text-[11px] text-[#765B62]">{sub}</p>
    </div>
  );
}

function SlaRuleEditorCard({
  rule,
  disabled,
  onSaved,
  onError,
}: {
  rule: SlaRule;
  disabled: boolean;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [resHours, setResHours] = useState(String(rule.resolution_hours));
  const [dueSoon, setDueSoon] = useState(String(rule.due_soon_threshold_hours));
  const [interval, setIntervalHours] = useState(String(rule.escalation_interval_hours));
  const [maxLvl, setMaxLvl] = useState(String(rule.max_escalation_level));
  const [l1, setL1] = useState(rule.l1_authority);
  const [l2, setL2] = useState(rule.l2_authority);
  const [l3, setL3] = useState(rule.l3_authority);
  const [saving, startSave] = useTransition();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.set("priority", rule.priority);
    fd.set("resolutionHours", resHours);
    fd.set("dueSoonThresholdHours", dueSoon);
    fd.set("escalationIntervalHours", interval);
    fd.set("maxEscalationLevel", maxLvl);
    fd.set("l1Authority", l1);
    fd.set("l2Authority", l2);
    fd.set("l3Authority", l3);

    startSave(async () => {
      const res = await adminUpdateSlaRule(fd);
      if (res.ok) onSaved(res.message ?? "SLA rule updated.");
      else onError(res.error ?? "Failed to update SLA rule.");
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-3 rounded-2xl border border-[rgba(180,35,60,0.16)] bg-[rgba(220,38,60,0.07)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-sm font-bold text-[#30151B]">{rule.label} Priority</span>
        <Button type="submit" variant="primary" size="sm" disabled={saving || disabled}>
          {saving ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
          Save
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-[#765B62]">Deadline (hrs)</span>
          <input type="number" min={1} max={720} value={resHours} onChange={(e) => setResHours(e.target.value)} className={cn(inputClass, "h-9 py-1 text-xs")} />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-[#765B62]">Due Soon (hrs)</span>
          <input type="number" min={1} max={360} value={dueSoon} onChange={(e) => setDueSoon(e.target.value)} className={cn(inputClass, "h-9 py-1 text-xs")} />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-[#765B62]">Esc. Interval</span>
          <input type="number" min={1} max={168} value={interval} onChange={(e) => setIntervalHours(e.target.value)} className={cn(inputClass, "h-9 py-1 text-xs")} />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-[#765B62]">Max Levels (1–3)</span>
          <input type="number" min={1} max={3} value={maxLvl} onChange={(e) => setMaxLvl(e.target.value)} className={cn(inputClass, "h-9 py-1 text-xs")} />
        </label>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <label className="block space-y-1">
          <span className="text-[10px] font-semibold text-[#765B62] uppercase">L1 Authority</span>
          <input type="text" value={l1} onChange={(e) => setL1(e.target.value)} className={cn(inputClass, "h-8 py-1 text-xs")} />
        </label>
        <label className="block space-y-1">
          <span className="text-[10px] font-semibold text-[#765B62] uppercase">L2 Authority</span>
          <input type="text" value={l2} onChange={(e) => setL2(e.target.value)} className={cn(inputClass, "h-8 py-1 text-xs")} />
        </label>
        <label className="block space-y-1">
          <span className="text-[10px] font-semibold text-[#765B62] uppercase">L3 Authority</span>
          <input type="text" value={l3} onChange={(e) => setL3(e.target.value)} className={cn(inputClass, "h-8 py-1 text-xs")} />
        </label>
      </div>
    </form>
  );
}
