"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Inbox,
  LoaderCircle,
  MapPin,
  MessageSquareText,
  ShieldAlert,
  SlidersHorizontal,
  Timer,
  TrendingUp,
  X,
} from "lucide-react";
import { officerGetAssignedIssueHistory, officerUpdateAssignedComplaint } from "@/lib/actions/officer";
import { PRIORITY_META, STATUS_META } from "@/lib/constants";
import { buildSlaRulesMap, computeIssueSla, SLA_STATUS_META } from "@/lib/sla";
import type { IssueStatus, IssueWithRelations, SlaRule, StatusHistoryEntry } from "@/lib/types";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { StatusHistoryTimeline } from "@/components/issues/status-history-timeline";
import { Button } from "@/components/ui/button";
import { Alert, inputClass } from "@/components/ui/field";

const OFFICER_ALLOWED_STATUSES: IssueStatus[] = ["acknowledged", "in_progress", "resolved", "rejected"];

export function OfficerDashboardClient({
  officerName,
  designation,
  departmentName,
  initialIssues,
  slaRules = [],
  migrationPending,
}: {
  officerName: string;
  designation: string;
  departmentName: string;
  initialIssues: IssueWithRelations[];
  slaRules?: SlaRule[];
  migrationPending: boolean;
}) {
  const router = useRouter();
  const [issues, setIssues] = useState<IssueWithRelations[]>(initialIssues);
  const [prevInitial, setPrevInitial] = useState(initialIssues);
  const [statusFilter, setStatusFilter] = useState<"all" | IssueStatus>("all");
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  if (initialIssues !== prevInitial) {
    setPrevInitial(initialIssues);
    setIssues(initialIssues);
  }

  const activeIssue = useMemo(
    () => issues.find((i) => i.id === activeIssueId) ?? null,
    [issues, activeIssueId],
  );

  const rulesMap = useMemo(() => buildSlaRulesMap(slaRules), [slaRules]);

  const counts = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let resolved = 0;
    let overdueOrBreached = 0;
    let dueSoon = 0;
    let resolvedOnTime = 0;
    let resolvedLate = 0;
    for (const i of issues) {
      if (i.status === "reported" || i.status === "acknowledged") pending += 1;
      else if (i.status === "in_progress") inProgress += 1;
      else if (i.status === "resolved") resolved += 1;

      const s = computeIssueSla(i, rulesMap);
      if (s.status === "overdue" || s.status === "breached") overdueOrBreached += 1;
      else if (s.status === "due_soon") dueSoon += 1;
      else if (s.status === "resolved_on_time") resolvedOnTime += 1;
      else if (s.status === "resolved_late") resolvedLate += 1;
    }
    const rSum = resolvedOnTime + resolvedLate;
    const slaCompliance =
      rSum > 0
        ? Math.round((resolvedOnTime / rSum) * 100)
        : issues.length > 0
          ? Math.round(((issues.length - overdueOrBreached) / issues.length) * 100)
          : 100;
    return {
      total: issues.length,
      pending,
      inProgress,
      resolved,
      overdueOrBreached,
      dueSoon,
      slaCompliance,
    };
  }, [issues, rulesMap]);

  const filtered = useMemo(() => {
    const base = statusFilter === "all" ? issues : issues.filter((i) => i.status === statusFilter);
    return base
      .map((issue) => ({ issue, sla: computeIssueSla(issue, rulesMap) }))
      .sort((a, b) => Number(b.sla.isOverdue) - Number(a.sla.isOverdue) || a.sla.remainingMs - b.sla.remainingMs);
  }, [issues, statusFilter, rulesMap]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Officer Hero */}
      <section className="glass-dark relative overflow-hidden rounded-3xl p-6 text-[#30151B] sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(214,184,191,0.06)_1px,transparent_0)] [background-size:24px_24px] opacity-80" />
        <div className="pointer-events-none absolute -top-24 right-8 size-72 rounded-full bg-[rgba(220,38,60,0.12)] blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-12 size-64 rounded-full bg-[rgba(220,38,60,0.10)] blur-3xl" />

        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1F3] px-3 py-1 text-xs font-semibold text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
                <Briefcase className="size-3.5 text-[#B4233C]" /> {designation}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)]">
                <Building2 className="size-3.5 text-[#B4233C]" /> {departmentName}
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#30151B] sm:text-3xl">
              Officer Workspace · {officerName}
            </h1>
            <p className="max-w-2xl text-sm text-[#765B62]">
              View complaints assigned directly to you, inspect field evidence, update resolution status, and record official remarks.
            </p>
          </div>
        </div>
      </section>

      {migrationPending && (
        <Alert tone="warning">
          Run <code className="break-all font-mono text-xs">supabase/migrations/0004_department_officers.sql</code> in Supabase SQL Editor to enable assigned complaint tracking.
        </Alert>
      )}

      {banner && <Alert tone={banner.tone}>{banner.text}</Alert>}

      {/* KPI Strip (Own Workload + Own SLA Performance) */}
      <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-3xl bg-white/75 p-4 shadow-[0_14px_32px_-16px_rgba(127,29,45,0.12)] ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md transition hover:bg-[#FFF1F3]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Assigned</span>
            <Briefcase className="size-4 text-[#B4233C]" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#30151B]">{counts.total}</p>
        </div>
        <div className="rounded-3xl bg-white/75 p-4 shadow-[0_14px_32px_-16px_rgba(127,29,45,0.12)] ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md transition hover:bg-[#FFF1F3]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Pending</span>
            <Clock className="size-4 text-[#765B62]" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#30151B]">{counts.pending}</p>
        </div>
        <div className="rounded-3xl bg-white/75 p-4 shadow-[0_14px_32px_-16px_rgba(127,29,45,0.12)] ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md transition hover:bg-[#FFF1F3]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>In Progress</span>
            <TrendingUp className="size-4 text-[#B4233C]" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#30151B]">{counts.inProgress}</p>
        </div>
        <div className="rounded-3xl bg-white/75 p-4 shadow-[0_14px_32px_-16px_rgba(127,29,45,0.12)] ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md transition hover:bg-[#FFF1F3]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Resolved</span>
            <CheckCircle2 className="size-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#30151B]">{counts.resolved}</p>
        </div>
        <div className="rounded-3xl bg-white/75 p-4 shadow-[0_14px_32px_-16px_rgba(127,29,45,0.12)] ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md transition hover:bg-[#FFF1F3]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Overdue SLA</span>
            <ShieldAlert className="size-4 text-[#B4233C]" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#B4233C]">{counts.overdueOrBreached}</p>
          <p className="text-[10px] text-[#765B62]">{counts.dueSoon} due soon</p>
        </div>
        <div className="rounded-3xl bg-white/75 p-4 shadow-[0_14px_32px_-16px_rgba(127,29,45,0.12)] ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md transition hover:bg-[#FFF1F3]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>My SLA Rate</span>
            <Timer className="size-4 text-[#B4233C]" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#30151B]">{counts.slaCompliance}%</p>
          <p className="text-[10px] text-[#765B62]">On-time compliance</p>
        </div>
      </section>

      {/* Filter pills + Assigned Complaints List */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-[0_20px_48px_-20px_rgba(127,29,45,0.14)] ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-xl sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-[#30151B]">My Assigned Complaints</h2>
            <p className="text-xs text-[#765B62]">
              Only complaints assigned to your account appear here.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "reported", "acknowledged", "in_progress", "resolved", "rejected"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                  statusFilter === st
                    ? "bg-[#B4233C] text-white shadow-[0_6px_18px_-6px_rgba(180,35,60,0.42)]"
                    : "bg-[#FFF1F3] text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)] hover:bg-[#FFF1F3] hover:text-[#30151B]",
                )}
              >
                {st === "all" ? `All (${issues.length})` : STATUS_META[st].label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] bg-[#FFF1F3]/85 py-14 text-center">
            <Inbox className="size-9 text-[#B4233C]" />
            <p className="mt-2.5 text-sm font-semibold text-[#30151B]">No assigned complaints in this view</p>
            <p className="mt-1 text-xs text-[#765B62]">
              New complaints assigned to you by municipal administrators will appear here immediately.
            </p>
          </div>
        ) : (
          <div className="mt-5 divide-y divide-[rgba(180,35,60,0.16)] overflow-hidden rounded-2xl border border-[rgba(180,35,60,0.16)] bg-[#FFF1F3]/85">
            {filtered.map(({ issue, sla }) => {
              const prio = PRIORITY_META[issue.priority];
              const slaMeta = SLA_STATUS_META[sla.status];
              return (
                <div
                  key={issue.id}
                  className={cn(
                    "flex flex-col justify-between gap-4 p-4 transition sm:flex-row sm:items-center",
                    sla.isOverdue
                      ? "bg-[rgba(220,38,60,0.10)] hover:bg-[rgba(220,38,60,0.10)]"
                      : sla.status === "due_soon"
                        ? "bg-[#FFF1F3] hover:bg-[#FFF1F3]"
                        : "hover:bg-[#FFF1F3]",
                  )}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#765B62]">{ticketId(issue.id)}</span>
                      <StatusBadge status={issue.status} />
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold", slaMeta.badge)}>
                        <span className={cn("size-1.5 rounded-full", slaMeta.dot)} />
                        {slaMeta.label}
                      </span>
                      <span className={cn("text-xs font-semibold", prio.className)}>{prio.label} priority</span>
                    </div>
                    <p className="font-bold text-[#30151B]">{issue.title}</p>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#765B62]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5 text-[#B4233C]" />
                        {issue.ward || issue.address || "Bhopal"}
                      </span>
                      <span>·</span>
                      <span className={cn("inline-flex items-center gap-1 font-semibold", sla.isOverdue ? "text-[#B4233C]" : "text-[#30151B]")}>
                        <Timer className="size-3.5" />
                        {sla.remainingLabel} (Due {formatDate(sla.dueAt)})
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setActiveIssueId(issue.id)}
                    >
                      <SlidersHorizontal className="size-3.5" /> Update Status
                    </Button>
                    <Link
                      href={`/issues/${issue.id}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#FFF1F3] px-3 py-2 text-xs font-semibold text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] transition hover:bg-[#FFF1F3] hover:ring-[#B4233C]/45"
                    >
                      View <ArrowUpRight className="size-3.5 text-[#765B62]" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Officer Status Update Slide-over Drawer */}
      {activeIssue && (
        <OfficerActionDrawer
          key={`${activeIssue.id}-${activeIssue.updated_at}`}
          issue={activeIssue}
          onClose={() => setActiveIssueId(null)}
          onSaved={(newStatus, note, msg) => {
            setIssues((prev) =>
              prev.map((i) =>
                i.id === activeIssue.id
                  ? { ...i, status: newStatus, resolution_note: note || i.resolution_note }
                  : i,
              ),
            );
            setBanner({ tone: "success", text: msg });
            setActiveIssueId(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function OfficerActionDrawer({
  issue,
  onClose,
  onSaved,
}: {
  issue: IssueWithRelations;
  onClose: () => void;
  onSaved: (newStatus: IssueStatus, note: string, msg: string) => void;
}) {
  const [status, setStatus] = useState<IssueStatus>(
    issue.status === "reported" ? "acknowledged" : issue.status,
  );
  const [note, setNote] = useState<string>(issue.resolution_note ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [history, setHistory] = useState<StatusHistoryEntry[] | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    officerGetAssignedIssueHistory(issue.id).then((res) => {
      if (active && res.ok) setHistory(res.history);
    });
    return () => {
      active = false;
    };
  }, [issue.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);

    if (status === "rejected" && !note.trim()) {
      setErr("Official remarks are mandatory when rejecting a complaint.");
      return;
    }

    startTransition(async () => {
      const fd = new FormData();
      fd.set("issueId", issue.id);
      fd.set("status", status);
      fd.set("note", note.trim());

      const res = await officerUpdateAssignedComplaint(fd);
      if (!res.ok) {
        setErr(res.error ?? "Could not update complaint.");
        return;
      }
      onSaved(status, note.trim(), `${ticketId(issue.id)}: ${res.message ?? "Updated"}`);
    });
  };

  return (
    <div className="fixed inset-0 z-[1200]" role="dialog" aria-modal="true" aria-label="Update assigned complaint">
      <button
        type="button"
        aria-label="Close panel"
        onClick={onClose}
        className="absolute inset-0 animate-fade-in bg-[#30151B]/35 backdrop-blur-sm"
      />

      <div className="absolute inset-y-0 right-0 flex w-full max-w-xl animate-slide-in flex-col bg-[#FFF7F7] text-[#30151B] shadow-[0_0_60px_-12px_rgba(127,29,45,0.22)] ring-1 ring-[rgba(180,35,60,0.16)]">
        <div className="tricolor h-1" />
        <div className="flex items-center justify-between border-b border-[rgba(180,35,60,0.16)] bg-[#FFF1F3] px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-[#B4233C] px-2.5 py-0.5 font-mono text-xs font-bold text-white ring-1 ring-[rgba(180,35,60,0.16)]">
                {ticketId(issue.id)}
              </span>
              <StatusBadge status={issue.status} />
            </div>
            <p className="mt-1 text-xs text-[#765B62]">Field Officer Status Update</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-xl text-[#765B62] transition hover:bg-[#FFF1F3] hover:text-[#30151B]"
            aria-label="Close drawer"
          >
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto p-6">
          {err && <Alert tone="error">{err}</Alert>}

          <div className="space-y-3 rounded-2xl bg-white/75 p-5 shadow-[0_14px_32px_-16px_rgba(127,29,45,0.12)] ring-1 ring-[rgba(180,35,60,0.16)]">
            <h2 className="font-display text-lg font-bold text-[#30151B]">{issue.title}</h2>
            <p className="text-sm leading-relaxed text-[#765B62]">{issue.description}</p>
            {issue.photo_url && (
              <div className="overflow-hidden rounded-xl ring-1 ring-[rgba(180,35,60,0.16)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={issue.photo_url}
                  alt={issue.title}
                  className="max-h-56 w-full object-cover"
                />
              </div>
            )}
            <p className="flex items-center gap-1.5 text-xs text-[#765B62]">
              <MapPin className="size-3.5 text-[#B4233C]" />
              {issue.address || issue.ward || "Bhopal"}
            </p>
          </div>

          <div className="space-y-4 rounded-2xl bg-white/75 p-5 shadow-[0_14px_32px_-16px_rgba(127,29,45,0.12)] ring-1 ring-[rgba(180,35,60,0.16)]">
            <div>
              <label className="block text-sm font-semibold text-[#30151B]">Select new status</label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {OFFICER_ALLOWED_STATUSES.map((s) => {
                  const active = status === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatus(s)}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition",
                        active
                          ? "bg-[#B4233C] text-white shadow-[0_8px_20px_-8px_rgba(180,35,60,0.42)] ring-2 ring-[#E85D75]"
                          : "bg-[#FFF1F3] text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)] hover:bg-[#FFF1F3] hover:text-[#30151B]",
                      )}
                    >
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ backgroundColor: STATUS_META[s].hex }} />
                        {STATUS_META[s].label}
                      </span>
                      {active && <Check className="size-3.5 text-[#30151B]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="officer-remarks" className="flex items-center gap-1.5 text-sm font-semibold text-[#30151B]">
                <MessageSquareText className="size-4 text-[#B4233C]" />
                Official remarks
                {status === "rejected" && <span className="text-xs font-bold text-[#B4233C]">* Required for rejection</span>}
              </label>
              <textarea
                id="officer-remarks"
                rows={4}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                required={status === "rejected"}
                placeholder={
                  status === "rejected"
                    ? "Explain clearly why this complaint is being rejected (visible to citizen)…"
                    : "Record inspection findings, field team action, or resolution remarks…"
                }
                className={inputClass}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isPending}
              >
                {isPending && <LoaderCircle className="size-4 animate-spin" />}
                Save Status Update
              </Button>
            </div>
          </div>

          {history && <StatusHistoryTimeline history={history} currentStatus={issue.status} compact />}
        </form>
      </div>
    </div>
  );
}
