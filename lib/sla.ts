import type { IssuePriority, IssueStatus, SlaRule, SlaStatus } from "@/lib/types";

/**
 * Fallback SLA defaults used ONLY before `0006_sla_escalation.sql` is applied.
 * Once the migration is executed, all deadlines and thresholds come live from `public.sla_rules`.
 */
export const FALLBACK_SLA_RULES: SlaRule[] = [
  {
    priority: "critical",
    label: "Critical",
    resolution_hours: 24,
    due_soon_threshold_hours: 6,
    escalation_interval_hours: 12,
    max_escalation_level: 3,
    l1_authority: "Department Head",
    l2_authority: "Zonal Commissioner",
    l3_authority: "Municipal Commissioner",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
  {
    priority: "high",
    label: "High",
    resolution_hours: 48,
    due_soon_threshold_hours: 12,
    escalation_interval_hours: 24,
    max_escalation_level: 3,
    l1_authority: "Department Head",
    l2_authority: "Zonal Commissioner",
    l3_authority: "Municipal Commissioner",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
  {
    priority: "medium",
    label: "Medium",
    resolution_hours: 72,
    due_soon_threshold_hours: 18,
    escalation_interval_hours: 24,
    max_escalation_level: 3,
    l1_authority: "Department Head",
    l2_authority: "Zonal Commissioner",
    l3_authority: "Municipal Commissioner",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
  {
    priority: "low",
    label: "Normal / Low",
    resolution_hours: 120,
    due_soon_threshold_hours: 24,
    escalation_interval_hours: 48,
    max_escalation_level: 3,
    l1_authority: "Department Head",
    l2_authority: "Zonal Commissioner",
    l3_authority: "Municipal Commissioner",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
];

export const SLA_STATUS_META: Record<
  SlaStatus,
  { label: string; citizenLabel: string; badge: string; dot: string; bar: string }
> = {
  on_track: {
    label: "On Track",
    citizenLabel: "On Track",
    badge: "bg-emerald-50/90 text-emerald-800 ring-1 ring-emerald-600/22",
    dot: "bg-emerald-600",
    bar: "bg-emerald-500",
  },
  due_soon: {
    label: "Due Soon",
    citizenLabel: "Due Soon",
    badge: "bg-amber-50/90 text-amber-900 ring-1 ring-amber-600/25",
    dot: "bg-amber-600",
    bar: "bg-amber-500",
  },
  overdue: {
    label: "Overdue",
    citizenLabel: "Overdue",
    badge: "bg-orange-50/90 text-orange-800 ring-1 ring-orange-600/25",
    dot: "bg-orange-600",
    bar: "bg-orange-500",
  },
  breached: {
    label: "Breached",
    citizenLabel: "Overdue",
    badge: "bg-[#FFF1F3] text-[#7F1D2D] ring-1 ring-[#B4233C]/28",
    dot: "bg-[#B4233C]",
    bar: "bg-[#B4233C]",
  },
  resolved_on_time: {
    label: "Resolved On Time",
    citizenLabel: "Resolved On Time",
    badge: "bg-emerald-50/90 text-emerald-800 ring-1 ring-emerald-600/22",
    dot: "bg-emerald-600",
    bar: "bg-emerald-500",
  },
  resolved_late: {
    label: "Resolved Late",
    citizenLabel: "Resolved Late",
    badge: "bg-amber-50/90 text-amber-900 ring-1 ring-amber-600/25",
    dot: "bg-amber-600",
    bar: "bg-amber-500",
  },
  closed_rejected: {
    label: "Closed (Rejected)",
    citizenLabel: "SLA Closed",
    badge: "bg-[#FFF1F3] text-[#765B62] ring-1 ring-[rgba(180,35,60,0.18)]",
    dot: "bg-[#765B62]",
    bar: "bg-[#9E8289]",
  },
};

export function formatDurationCompact(ms: number): string {
  const abs = Math.max(0, Math.abs(ms));
  const totalMins = Math.floor(abs / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;

  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  return `${Math.max(1, mins)}m`;
}

export interface ComputedSla {
  status: SlaStatus;
  startedAt: string;
  dueAt: string;
  closedAt: string | null;
  resolutionHours: number;
  elapsedMs: number;
  remainingMs: number;
  progressPercent: number;
  elapsedLabel: string;
  remainingLabel: string;
  isActive: boolean;
  isOverdue: boolean;
  isBreached: boolean;
  escalationLevel: number;
  escalatedAt: string | null;
}

export interface SlaIssueInput {
  status: IssueStatus;
  priority: IssuePriority;
  created_at: string;
  updated_at?: string | null;
  resolved_at?: string | null;
  sla_started_at?: string | null;
  sla_due_at?: string | null;
  sla_closed_at?: string | null;
  sla_breached?: boolean | null;
  escalation_level?: number | null;
  escalated_at?: string | null;
}

export function buildSlaRulesMap(rules: SlaRule[]): Record<IssuePriority, SlaRule> {
  const map = {} as Record<IssuePriority, SlaRule>;
  for (const r of FALLBACK_SLA_RULES) map[r.priority] = r;
  for (const r of rules) map[r.priority] = r;
  return map;
}

/**
 * Computes SLA status, remaining/elapsed time, and progress percentage
 * using configured `public.sla_rules` and UTC timestamps.
 */
export function computeIssueSla(
  issue: SlaIssueInput,
  rulesMap: Record<IssuePriority, SlaRule>,
  nowMs: number = Date.now(),
): ComputedSla {
  const rule = rulesMap[issue.priority] ?? FALLBACK_SLA_RULES[2];
  const startedIso = issue.sla_started_at || issue.created_at;
  const startMs = new Date(startedIso).getTime();
  const totalWindowMs = rule.resolution_hours * 3600_000;
  const dueMs = issue.sla_due_at ? new Date(issue.sla_due_at).getTime() : startMs + totalWindowMs;
  const dueIso = new Date(dueMs).toISOString();
  const dueSoonMs = rule.due_soon_threshold_hours * 3600_000;

  const isClosed = issue.status === "resolved" || issue.status === "rejected";
  const closedIso = isClosed
    ? issue.sla_closed_at || issue.resolved_at || issue.updated_at || issue.created_at
    : null;
  const effectiveEndMs = closedIso ? new Date(closedIso).getTime() : nowMs;

  const elapsedMs = Math.max(0, effectiveEndMs - startMs);
  const remainingMs = dueMs - effectiveEndMs;
  const spanMs = Math.max(1, dueMs - startMs);
  const progressPercent = Math.min(100, Math.max(0, Math.round((elapsedMs / spanMs) * 100)));

  const escalationLevel = Number(issue.escalation_level ?? 0);
  const escalatedAt = issue.escalated_at ?? null;

  let status: SlaStatus;
  if (issue.status === "resolved") {
    status = effectiveEndMs <= dueMs ? "resolved_on_time" : "resolved_late";
  } else if (issue.status === "rejected") {
    status = "closed_rejected";
  } else if (remainingMs < 0) {
    status = issue.sla_breached || escalationLevel > 0 ? "breached" : "overdue";
  } else if (remainingMs <= dueSoonMs) {
    status = "due_soon";
  } else {
    status = "on_track";
  }

  const isOverdue = !isClosed && remainingMs < 0;
  const isBreached = Boolean(issue.sla_breached) || status === "breached" || status === "resolved_late";

  let remainingLabel: string;
  if (status === "resolved_on_time") {
    remainingLabel = `Closed ${formatDurationCompact(Math.max(0, remainingMs))} before deadline`;
  } else if (status === "resolved_late") {
    remainingLabel = `Closed ${formatDurationCompact(Math.abs(remainingMs))} past deadline`;
  } else if (status === "closed_rejected") {
    remainingLabel = "SLA timer stopped";
  } else if (remainingMs < 0) {
    remainingLabel = `${formatDurationCompact(Math.abs(remainingMs))} overdue`;
  } else {
    remainingLabel = `${formatDurationCompact(remainingMs)} remaining`;
  }

  return {
    status,
    startedAt: startedIso,
    dueAt: dueIso,
    closedAt: closedIso,
    resolutionHours: rule.resolution_hours,
    elapsedMs,
    remainingMs,
    progressPercent,
    elapsedLabel: `${formatDurationCompact(elapsedMs)} elapsed`,
    remainingLabel,
    isActive: !isClosed,
    isOverdue,
    isBreached,
    escalationLevel,
    escalatedAt,
  };
}
