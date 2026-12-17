import type { UserRole } from "@/lib/types";

export interface ComplaintAccessActor {
  id: string;
  role: UserRole;
  /**
   * Required to be `true` for officers (`officers.is_active === true`).
   * Deactivated officers cannot access assigned complaints.
   */
  isActiveOfficer?: boolean;
}

export interface ComplaintAccessTarget {
  reporter_id: string;
  assigned_officer_id?: string | null;
}

export type ComplaintAccessDecisionReason =
  | "unauthenticated"
  | "allowed_admin"
  | "allowed_owner"
  | "allowed_assigned_officer"
  | "forbidden";

export interface ComplaintAccessDecision {
  allowed: boolean;
  reason: ComplaintAccessDecisionReason;
}

/**
 * Single source of truth for complaint detail & interaction authorization.
 *
 * Access policy:
 *  - Unauthenticated user: DENIED
 *  - Admin (`role === "admin"`): ALLOWED
 *  - Reporting citizen (`reporter_id === user.id`): ALLOWED
 *  - Active assigned officer (`role === "officer"`, `isActiveOfficer === true`,
 *    and `assigned_officer_id === user.id`): ALLOWED
 *  - Any other citizen, unassigned officer, or deactivated officer: DENIED
 */
export function evaluateComplaintAccess(
  actor: ComplaintAccessActor | null | undefined,
  complaint: ComplaintAccessTarget | null | undefined,
): ComplaintAccessDecision {
  if (!actor || !actor.id) {
    return { allowed: false, reason: "unauthenticated" };
  }

  if (!complaint) {
    return { allowed: false, reason: "forbidden" };
  }

  if (actor.role === "admin") {
    return { allowed: true, reason: "allowed_admin" };
  }

  if (complaint.reporter_id && complaint.reporter_id === actor.id) {
    return { allowed: true, reason: "allowed_owner" };
  }

  if (
    actor.role === "officer" &&
    actor.isActiveOfficer === true &&
    Boolean(complaint.assigned_officer_id) &&
    complaint.assigned_officer_id === actor.id
  ) {
    return { allowed: true, reason: "allowed_assigned_officer" };
  }

  return { allowed: false, reason: "forbidden" };
}

export function canAccessComplaint(
  actor: ComplaintAccessActor | null | undefined,
  complaint: ComplaintAccessTarget | null | undefined,
): boolean {
  return evaluateComplaintAccess(actor, complaint).allowed;
}

/**
 * Returns true for `/issues/<id>` detail routes (and `/issues/new`),
 * while leaving `/issues` itself untouched by the detail redirect.
 */
export function isProtectedIssueDetailPath(pathname: string): boolean {
  if (!pathname.startsWith("/issues/")) return false;
  const remainder = pathname.slice("/issues/".length).trim();
  return remainder.length > 0;
}
