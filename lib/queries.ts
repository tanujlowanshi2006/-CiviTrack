import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  BHOPAL_CENTER,
  FALLBACK_CATEGORIES,
  getWardPriority,
  normalizeWardDisplayName,
  normalizeWardKey,
  PHOTO_BUCKET,
  WARD_PRIORITY_META,
} from "@/lib/constants";
import { DEMO_ISSUES, DEMO_STATS, FALLBACK_DEPARTMENTS, getDemoComments, getDemoHistory } from "@/lib/demo-data";
import { evaluateComplaintAccess } from "@/lib/issue-access";
import {
  buildSlaRulesMap,
  computeIssueSla,
  FALLBACK_SLA_RULES,
} from "@/lib/sla";
import type {
  AdminAnalyticsData,
  AdminFeedbackPageData,
  AdminFeedbackRow,
  AdminOfficersData,
  AdminSlaPageData,
  AdminWardTrackingData,
  AnalyticsRecentIssue,
  Category,
  CategoryAnalyticsRow,
  CitizenNotification,
  CommentWithAuthor,
  ComplaintFeedback,
  Department,
  DepartmentAnalyticsRow,
  DepartmentSatisfactionRow,
  DepartmentSlaRow,
  FeedbackAnalyticsSummary,
  IssuePriority,
  IssueStatus,
  IssueStats,
  IssueWithRelations,
  MonthlyTrendPoint,
  OfficerSlaRow,
  OfficerWorkloadRow,
  SlaAnalyticsSummary,
  SlaEscalationLog,
  SlaJobRunRow,
  SlaRule,
  StatusHistoryEntry,
  UserRole,
  WardSummaryRow,
} from "@/lib/types";

const ISSUE_SELECT = `
  *,
  category:categories(id, name, slug, color),
  department:departments(id, name)
`;

const SIGNED_PHOTO_TTL_SECONDS = 60 * 60; // 1 hour

/**
 * Extracts a bucket-relative object path (`<userId>/<filename>`) from either a stored object path
 * or a legacy Supabase `/storage/v1/object/public/issue-photos/...` URL.
 * Returns `null` if the value is an external `https://` image URL that doesn't live in `issue-photos`.
 */
function extractStoragePath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Handle legacy public or signed Supabase storage URLs
  for (const marker of [`/object/public/${PHOTO_BUCKET}/`, `/object/sign/${PHOTO_BUCKET}/`]) {
    const idx = trimmed.indexOf(marker);
    if (idx !== -1) {
      const after = trimmed.slice(idx + marker.length).split("?")[0] ?? "";
      return decodeURIComponent(after).replace(/^\/+/, "");
    }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return null; // External URL (e.g. demo / external image), already directly renderable
  }

  // Normalize accidental leading slashes or duplicate `issue-photos/` bucket prefix
  let cleaned = trimmed.replace(/^\/+/, "");
  if (cleaned.startsWith(`${PHOTO_BUCKET}/`)) {
    cleaned = cleaned.slice(PHOTO_BUCKET.length + 1);
  }
  return cleaned || null;
}

/**
 * Resolves private `photo_url` / `resolution_photo_url` storage paths into short-lived signed URLs
 * for authorized callers (photo owner or municipal admin, enforced by Supabase Storage RLS).
 * For anonymous or non-owner citizens, signing returns no URL and we set `photo_url: null`
 * so raw storage paths are never rendered as broken `<img src="...">` links or leaked to unauthorized users.
 */
async function attachSignedPhotoUrls(
  supabase: Awaited<ReturnType<typeof createClient>>,
  issues: IssueWithRelations[],
  hasAuthenticatedSession: boolean,
): Promise<IssueWithRelations[]> {
  if (issues.length === 0) return issues;

  const pathsToSign = new Set<string>();
  for (const item of issues) {
    const p1 = extractStoragePath(item.photo_url);
    const p2 = extractStoragePath(item.resolution_photo_url);
    if (p1) pathsToSign.add(p1);
    if (p2) pathsToSign.add(p2);
  }

  if (pathsToSign.size === 0) return issues;

  const signedMap = new Map<string, string>();
  if (hasAuthenticatedSession) {
    const pathList = Array.from(pathsToSign);
    const { data, error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(pathList, SIGNED_PHOTO_TTL_SECONDS);

    if (!error && data) {
      for (const entry of data) {
        const normalizedEntryPath = entry.path ? extractStoragePath(entry.path) : null;
        if (normalizedEntryPath && entry.signedUrl && !entry.error) {
          signedMap.set(normalizedEntryPath, entry.signedUrl);
        }
      }
    }

    // Fallback to individual `createSignedUrl` for any path missing from batch response
    const missing = pathList.filter((p) => !signedMap.has(p));
    if (missing.length > 0) {
      await Promise.all(
        missing.map(async (p) => {
          const single = await supabase.storage
            .from(PHOTO_BUCKET)
            .createSignedUrl(p, SIGNED_PHOTO_TTL_SECONDS);
          if (!single.error && single.data?.signedUrl) {
            signedMap.set(p, single.data.signedUrl);
          }
        }),
      );
    }
  }

  return issues.map((item) => {
    const p1 = extractStoragePath(item.photo_url);
    const p2 = extractStoragePath(item.resolution_photo_url);
    return {
      ...item,
      photo_url: p1 ? (signedMap.get(p1) ?? null) : item.photo_url,
      resolution_photo_url: p2 ? (signedMap.get(p2) ?? null) : item.resolution_photo_url,
    };
  });
}

export async function getCategories(): Promise<Category[]> {
  if (!isSupabaseConfigured) return FALLBACK_CATEGORIES;
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("*").order("id");
  return data && data.length > 0 ? (data as Category[]) : FALLBACK_CATEGORIES;
}

export async function getDepartments(): Promise<Department[]> {
  if (!isSupabaseConfigured) return FALLBACK_DEPARTMENTS;
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("*").order("id");
  return data && data.length > 0 ? (data as Department[]) : FALLBACK_DEPARTMENTS;
}

export async function getIssueStats(): Promise<IssueStats> {
  if (!isSupabaseConfigured) return DEMO_STATS;
  const supabase = await createClient();
  const { data } = await supabase.from("issue_stats").select("*").maybeSingle();
  if (!data) return { total: 0, open: 0, resolved: 0, rejected: 0, avg_resolution_days: null };
  return {
    total: Number(data.total ?? 0),
    open: Number(data.open ?? 0),
    resolved: Number(data.resolved ?? 0),
    rejected: Number(data.rejected ?? 0),
    avg_resolution_days: data.avg_resolution_days !== null ? Number(data.avg_resolution_days) : null,
  };
}

export interface IssueFilters {
  status?: string;
  priority?: string;
  category?: string;
  departmentId?: string;
  ward?: string;
  q?: string;
  sort?: "newest" | "upvotes" | "priority";
  limit?: number;
  signPhotos?: boolean;
}

export async function getIssues(filters: IssueFilters = {}): Promise<{ issues: IssueWithRelations[]; isDemo: boolean }> {
  if (!isSupabaseConfigured) {
    let list = [...DEMO_ISSUES];
    if (filters.status && filters.status !== "all") {
      list = list.filter((i) => i.status === filters.status);
    }
    if (filters.priority && filters.priority !== "all") {
      list = list.filter((i) => i.priority === filters.priority);
    }
    if (filters.category && filters.category !== "all") {
      list = list.filter((i) => i.category?.slug === filters.category);
    }
    if (filters.departmentId && filters.departmentId !== "all") {
      if (filters.departmentId === "unassigned") {
        list = list.filter((i) => i.department_id === null);
      } else {
        list = list.filter((i) => String(i.department_id) === filters.departmentId);
      }
    }
    if (filters.ward && filters.ward !== "all") {
      list = list.filter((i) => i.ward?.toLowerCase() === filters.ward?.toLowerCase());
    }
    if (filters.q) {
      const q = filters.q.toLowerCase();
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.id.toLowerCase().includes(q) ||
          (i.address ?? "").toLowerCase().includes(q) ||
          (i.ward ?? "").toLowerCase().includes(q),
      );
    }
    const prioRank: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
    if (filters.sort === "upvotes") {
      list.sort((a, b) => b.upvote_count - a.upvote_count);
    } else if (filters.sort === "priority") {
      list.sort((a, b) => (prioRank[b.priority] ?? 0) - (prioRank[a.priority] ?? 0));
    } else {
      list.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
    }
    if (filters.limit) list = list.slice(0, filters.limit);
    return { issues: list, isDemo: true };
  }

  const supabase = await createClient();
  let query = supabase.from("issues").select(ISSUE_SELECT);

  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status as IssueStatus);
  }
  if (filters.priority && filters.priority !== "all") {
    query = query.eq("priority", filters.priority);
  }
  if (filters.category && filters.category !== "all") {
    const cats = await getCategories();
    const match = cats.find((c) => c.slug === filters.category);
    if (match) query = query.eq("category_id", match.id);
  }
  if (filters.departmentId && filters.departmentId !== "all") {
    if (filters.departmentId === "unassigned") {
      query = query.is("department_id", null);
    } else {
      query = query.eq("department_id", Number(filters.departmentId));
    }
  }
  if (filters.ward && filters.ward !== "all") {
    query = query.ilike("ward", filters.ward);
  }
  if (filters.q) {
    const safe = filters.q.replace(/[%_,]/g, " ").trim();
    if (safe) {
      query = query.or(`title.ilike.%${safe}%,description.ilike.%${safe}%,address.ilike.%${safe}%,ward.ilike.%${safe}%`);
    }
  }
  if (filters.sort === "upvotes") {
    query = query.order("upvote_count", { ascending: false }).order("created_at", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }
  query = query.limit(filters.limit ?? 100);

  const { data } = await query;
  const rawIssues = (data ?? []) as unknown as IssueWithRelations[];

  if (filters.signPhotos) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const signed = await attachSignedPhotoUrls(supabase, rawIssues, Boolean(user));
    return { issues: signed, isDemo: false };
  }

  // Strip raw private storage paths from unsigned public lists (e.g. /, /issues, /map)
  // so raw `<userId>/<filename>` paths are never exposed or rendered as broken relative URLs.
  const sanitized = rawIssues.map((item) => ({
    ...item,
    photo_url: extractStoragePath(item.photo_url) ? null : item.photo_url,
    resolution_photo_url: extractStoragePath(item.resolution_photo_url) ? null : item.resolution_photo_url,
  }));
  return { issues: sanitized, isDemo: false };
}

export type IssueDetailAccessStatus = "ok" | "unauthenticated" | "forbidden" | "not_found";

export async function getIssueDetail(id: string): Promise<{
  access: IssueDetailAccessStatus;
  issue: IssueWithRelations | null;
  hasRestrictedPhoto: boolean;
  reporterName: string;
  history: StatusHistoryEntry[];
  comments: CommentWithAuthor[];
  hasUpvoted: boolean;
  isDemo: boolean;
}> {
  const emptyResult = (access: IssueDetailAccessStatus) => ({
    access,
    issue: null,
    hasRestrictedPhoto: false,
    reporterName: "",
    history: [] as StatusHistoryEntry[],
    comments: [] as CommentWithAuthor[],
    hasUpvoted: false,
    isDemo: false,
  });

  if (!isSupabaseConfigured) {
    const found = DEMO_ISSUES.find((i) => i.id === id) ?? null;
    if (!found) {
      return { ...emptyResult("not_found"), isDemo: true };
    }
    return {
      access: "ok",
      issue: found,
      hasRestrictedPhoto: false,
      reporterName: "Bhopal Citizen",
      history: getDemoHistory(found),
      comments: getDemoComments(found.id),
      hasUpvoted: false,
      isDemo: true,
    };
  }

  const supabase = await createClient();

  // 1. Authenticate caller BEFORE querying any complaint or child records
  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();

  if (!currentUser) {
    return emptyResult("unauthenticated");
  }

  // 2. Load caller role/active-officer status and target issue in parallel
  const [viewerProfileRes, viewerOfficerRes, issueRes] = await Promise.all([
    supabase.from("profiles").select("id, full_name, role").eq("id", currentUser.id).maybeSingle(),
    supabase.from("officers").select("is_active").eq("user_id", currentUser.id).maybeSingle(),
    supabase.from("issues").select(ISSUE_SELECT).eq("id", id).maybeSingle(),
  ]);

  const viewerRole: UserRole =
    viewerProfileRes.data?.role === "admin"
      ? "admin"
      : viewerProfileRes.data?.role === "officer"
        ? "officer"
        : "citizen";
  const isActiveOfficer = viewerRole === "officer" && viewerOfficerRes.data?.is_active === true;

  if (!issueRes.data) {
    // Note: Once migration 0007 RLS is active, unauthorized queries also return 0 rows (not_found).
    return emptyResult("not_found");
  }

  const rawIssue = issueRes.data as unknown as IssueWithRelations;

  // 3. Enforce strict server-side complaint authorization (owner | admin | active assigned officer)
  //    BEFORE loading status_history, comments, profiles, upvotes, or signing private photos.
  const decision = evaluateComplaintAccess(
    { id: currentUser.id, role: viewerRole, isActiveOfficer },
    { reporter_id: rawIssue.reporter_id, assigned_officer_id: rawIssue.assigned_officer_id },
  );

  if (!decision.allowed) {
    return emptyResult("forbidden");
  }

  const hadPhotoOnRecord = Boolean(rawIssue.photo_url);

  // 4. Caller is authorized — now load status history, comments, and upvote state
  const [historyRes, rawCommentsRes, upvoteRes] = await Promise.all([
    supabase.from("status_history").select("*").eq("issue_id", id).order("changed_at", { ascending: true }),
    supabase
      .from("comments")
      .select("id, issue_id, user_id, body, created_at")
      .eq("issue_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("upvotes")
      .select("issue_id")
      .eq("issue_id", id)
      .eq("user_id", currentUser.id)
      .maybeSingle(),
  ]);

  const rawHistory = (historyRes.data ?? []) as StatusHistoryEntry[];
  const rawComments = (rawCommentsRes.data ?? []) as Array<{
    id: string;
    issue_id: string;
    user_id: string;
    body: string;
    created_at: string;
  }>;

  const { data: profilesData } = await supabase.rpc("get_issue_actor_profiles", {
    p_issue_id: id,
  });

  const actorRows = (profilesData ?? []) as Array<{
    id: string;
    display_name: string;
    role: string;
  }>;

  const profileMap = new Map<string, { full_name: string; role: UserRole }>();
  for (const p of actorRows) {
    const role: UserRole =
      p.role === "admin" ? "admin" : p.role === "officer" ? "officer" : "citizen";
    profileMap.set(p.id, {
      full_name: p.display_name,
      role,
    });
  }

  const reporterName = profileMap.get(rawIssue.reporter_id)?.full_name || "Verified Citizen";
  const hasUpvoted = Boolean(upvoteRes.data);

  const [signedIssue] = await attachSignedPhotoUrls(supabase, [rawIssue], true);
  const hasRestrictedPhoto = hadPhotoOnRecord && !signedIssue.photo_url;

  const history: StatusHistoryEntry[] = rawHistory.map((h) => ({
    ...h,
    actor: h.changed_by ? (profileMap.get(h.changed_by) ?? null) : null,
  }));

  const comments: CommentWithAuthor[] = rawComments.map((c) => ({
    ...c,
    author: profileMap.get(c.user_id) ?? null,
  }));

  return {
    access: "ok",
    issue: signedIssue,
    hasRestrictedPhoto,
    reporterName,
    history,
    comments,
    hasUpvoted,
    isDemo: false,
  };
}

export async function getMyIssues(userId: string): Promise<IssueWithRelations[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("issues")
    .select(ISSUE_SELECT)
    .eq("reporter_id", userId)
    .order("created_at", { ascending: false });
  const rawIssues = (data ?? []) as unknown as IssueWithRelations[];
  return attachSignedPhotoUrls(supabase, rawIssues, true);
}

/**
 * Fetches notifications for the currently signed-in citizen.
 * - Uses `public.notifications` (enforced by RLS `auth.uid() = user_id`) once migration 0003 is applied.
 * - Automatically falls back to deriving status-change alerts from `public.status_history` for the user's
 *   own reported issues if migration 0003 hasn't been executed yet, so the UI never breaks.
 */
export async function getUserNotifications(
  userId: string,
  limit = 50,
): Promise<{ notifications: CitizenNotification[]; usesDedicatedTable: boolean }> {
  if (!isSupabaseConfigured) {
    const demoList: CitizenNotification[] = DEMO_ISSUES.slice(0, 4).map((iss, idx) => ({
      id: `demo-notif-${idx + 1}`,
      user_id: userId,
      issue_id: iss.id,
      issue_title: iss.title,
      old_status: iss.status === "resolved" ? "in_progress" : "reported",
      new_status: iss.status,
      note:
        iss.resolution_note ||
        `Updated by ${iss.department?.name ?? "BMC Control Desk"} for ${iss.ward ?? "Bhopal"}.`,
      is_read: idx > 1,
      read_at: idx > 1 ? iss.updated_at : null,
      created_at: iss.updated_at,
    }));
    return { notifications: demoList, usesDedicatedTable: false };
  }

  const supabase = await createClient();

  // Primary path: dedicated `public.notifications` table (created by 0003_notifications.sql)
  let { data, error } = await supabase
    .from("notifications")
    .select(
      "id, user_id, issue_id, old_status, new_status, note, notification_type, escalation_id, is_read, read_at, created_at, issue:issues(title)",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  // Graceful fallback if 0006_sla_escalation.sql hasn't added notification_type / escalation_id yet
  if (error && error.message.includes("notification_type")) {
    const retry = await supabase
      .from("notifications")
      .select(
        "id, user_id, issue_id, old_status, new_status, note, is_read, read_at, created_at, issue:issues(title)",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
    data = retry.data as typeof data;
    error = retry.error;
  }

  if (!error && data) {
    const mapped: CitizenNotification[] = (
      data as unknown as Array<{
        id: string;
        user_id: string;
        issue_id: string;
        old_status: IssueStatus | null;
        new_status: IssueStatus;
        note: string | null;
        notification_type?: "status_change" | "sla_overdue" | "sla_escalation";
        escalation_id?: string | null;
        is_read: boolean;
        read_at: string | null;
        created_at: string;
        issue: { title: string } | null;
      }>
    ).map((row) => ({
      id: row.id,
      user_id: row.user_id,
      issue_id: row.issue_id,
      issue_title: row.issue?.title ?? "Civic complaint",
      old_status: row.old_status,
      new_status: row.new_status,
      note: row.note,
      notification_type: row.notification_type ?? "status_change",
      escalation_id: row.escalation_id ?? null,
      is_read: row.is_read,
      read_at: row.read_at,
      created_at: row.created_at,
    }));
    return { notifications: mapped, usesDedicatedTable: true };
  }

  // Fallback path (before 0003_notifications.sql is executed): derive strictly from the user's own issues + status_history
  const { data: myIssues } = await supabase
    .from("issues")
    .select("id, title")
    .eq("reporter_id", userId);

  if (!myIssues || myIssues.length === 0) {
    return { notifications: [], usesDedicatedTable: false };
  }

  const titleById = new Map<string, string>(myIssues.map((i) => [i.id, i.title]));
  const issueIds = myIssues.map((i) => i.id);

  const { data: histRows } = await supabase
    .from("status_history")
    .select("id, issue_id, old_status, new_status, note, changed_at")
    .in("issue_id", issueIds)
    .not("old_status", "is", null)
    .order("changed_at", { ascending: false })
    .limit(limit);

  const derived: CitizenNotification[] = (
    (histRows ?? []) as Array<{
      id: string;
      issue_id: string;
      old_status: IssueStatus | null;
      new_status: IssueStatus;
      note: string | null;
      changed_at: string;
    }>
  ).map((h) => ({
    id: h.id,
    user_id: userId,
    issue_id: h.issue_id,
    issue_title: titleById.get(h.issue_id) ?? "Civic complaint",
    old_status: h.old_status,
    new_status: h.new_status,
    note: h.note,
    is_read: false,
    read_at: null,
    created_at: h.changed_at,
  }));

  return { notifications: derived, usesDedicatedTable: false };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

function toIstYearMonth(iso: string): string {
  // Shift UTC timestamp by +05:30 to get Bhopal (IST) year-month deterministically
  const d = new Date(new Date(iso).getTime() + 330 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split("-");
  const mIdx = Number(mStr) - 1;
  const month = MONTH_NAMES[mIdx] ?? mStr;
  return `${month} '${yStr.slice(-2)}`;
}

function buildMonthSeries(fromDate: string | null, toDate: string | null, issueMonthKeys: string[]): string[] {
  const nowIst = new Date(Date.now() + 330 * 60 * 1000);
  const defaultEndY = nowIst.getUTCFullYear();
  const defaultEndM = nowIst.getUTCMonth(); // 0-indexed

  let endY = defaultEndY;
  let endM = defaultEndM;
  if (toDate && DATE_RE.test(toDate)) {
    const [y, m] = toDate.split("-").map(Number);
    endY = y;
    endM = m - 1;
  }

  let startY: number;
  let startM: number;
  if (fromDate && DATE_RE.test(fromDate)) {
    const [y, m] = fromDate.split("-").map(Number);
    startY = y;
    startM = m - 1;
  } else {
    // Default to last 6 months ending at endY/endM (or earlier if issues exist in last 12 months)
    const d = new Date(Date.UTC(endY, endM - 5, 1));
    startY = d.getUTCFullYear();
    startM = d.getUTCMonth();
  }

  // Clamp to max 12 months for chart readability while preserving the latest months
  const totalMonths = (endY - startY) * 12 + (endM - startM) + 1;
  if (totalMonths > 12) {
    const d = new Date(Date.UTC(endY, endM - 11, 1));
    startY = d.getUTCFullYear();
    startM = d.getUTCMonth();
  } else if (totalMonths < 1) {
    startY = endY;
    startM = endM;
  }

  const keys: string[] = [];
  const cursor = new Date(Date.UTC(startY, startM, 1));
  const endMarker = endY * 12 + endM;
  while (cursor.getUTCFullYear() * 12 + cursor.getUTCMonth() <= endMarker) {
    const ym = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}`;
    keys.push(ym);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  // Ensure any issue month within the selected window appears if it wasn't already covered
  const keySet = new Set(keys);
  for (const k of issueMonthKeys) {
    if (!keySet.has(k)) {
      keys.push(k);
      keySet.add(k);
    }
  }
  keys.sort();
  return keys.slice(-12);
}

/**
 * Fetches live Admin Analytics directly from Supabase (`public.issue_stats`, `public.issues`,
 * `public.departments`, `public.categories`) with optional date-range filtering (`created_at`).
 * Never substitutes hardcoded demo issues when Supabase is configured.
 */
export async function getAdminAnalytics(opts?: {
  from?: string | null;
  to?: string | null;
}): Promise<AdminAnalyticsData> {
  const fromDate = opts?.from && DATE_RE.test(opts.from) ? opts.from : null;
  const toDate = opts?.to && DATE_RE.test(opts.to) ? opts.to : null;

  if (!isSupabaseConfigured) {
    return {
      isLive: false,
      fromDate,
      toDate,
      allTimeStats: { total: 0, open: 0, resolved: 0, rejected: 0, avg_resolution_days: null },
      totals: {
        total: 0,
        pending: 0,
        reported: 0,
        acknowledged: 0,
        inProgress: 0,
        resolved: 0,
        rejected: 0,
        resolutionRate: 0,
        avgResolutionDays: null,
      },
      departmentDistribution: [],
      categoryDistribution: [],
      monthlyTrends: [],
      wardSummary: [],
      officerPerformance: [],
      feedbackAnalytics: {
        migrationPending: false,
        totalCount: 0,
        avgRating: null,
        fiveStarCount: 0,
        lowRatingCount: 0,
        distribution: [5, 4, 3, 2, 1].map((r) => ({ rating: r as 1 | 2 | 3 | 4 | 5, count: 0, percent: 0 })),
        departmentSatisfaction: [],
      },
      slaAnalytics: {
        migrationPending: false,
        compliancePercent: 0,
        resolvedOnTime: 0,
        resolvedLate: 0,
        activeTotal: 0,
        onTrack: 0,
        dueSoon: 0,
        overdue: 0,
        breached: 0,
        escalated: 0,
        departmentCompliance: [],
        escalationTrends: [],
      },
      recentComplaints: [],
    };
  }

  const supabase = await createClient();

  let issuesQuery = supabase
    .from("issues")
    .select(
      "id, title, status, priority, ward, lat, lng, category_id, department_id, created_at, updated_at, resolved_at, category:categories(id, name, slug, icon, color), department:departments(id, name)",
    )
    .order("created_at", { ascending: false })
    .limit(2000);

  if (fromDate) {
    issuesQuery = issuesQuery.gte("created_at", `${fromDate}T00:00:00+05:30`);
  }
  if (toDate) {
    issuesQuery = issuesQuery.lte("created_at", `${toDate}T23:59:59.999+05:30`);
  }

  const [statsRes, deptsRes, catsRes, issuesRes] = await Promise.all([
    supabase.from("issue_stats").select("*").maybeSingle(),
    supabase.from("departments").select("id, name, description").order("id"),
    supabase.from("categories").select("id, name, slug, icon, color, default_department_id").order("id"),
    issuesQuery,
  ]);

  const rawStats = statsRes.data as
    | {
        total: number;
        open: number;
        resolved: number;
        rejected: number;
        avg_resolution_days: number | null;
      }
    | null;

  const allTimeStats: IssueStats = rawStats
    ? {
        total: Number(rawStats.total ?? 0),
        open: Number(rawStats.open ?? 0),
        resolved: Number(rawStats.resolved ?? 0),
        rejected: Number(rawStats.rejected ?? 0),
        avg_resolution_days:
          rawStats.avg_resolution_days === null ? null : Number(rawStats.avg_resolution_days),
      }
    : { total: 0, open: 0, resolved: 0, rejected: 0, avg_resolution_days: null };

  const departments = (deptsRes.data ?? []) as Department[];
  const categories = (catsRes.data ?? []) as Category[];

  type RawAnalyticsRow = {
    id: string;
    title: string;
    status: IssueStatus;
    priority: IssuePriority;
    ward: string | null;
    lat: number;
    lng: number;
    category_id: number;
    department_id: number | null;
    created_at: string;
    updated_at?: string | null;
    resolved_at: string | null;
    category: Pick<Category, "id" | "name" | "slug" | "icon" | "color"> | null;
    department: Pick<Department, "id" | "name"> | null;
  };

  const rows = ((issuesRes.data ?? []) as unknown as RawAnalyticsRow[]);

  // 1. Totals & Status counts
  let reported = 0;
  let acknowledged = 0;
  let inProgress = 0;
  let resolved = 0;
  let rejected = 0;
  let resolvedDurationDaysSum = 0;
  let resolvedWithTimestampCount = 0;

  // Department buckets
  const deptBuckets = new Map<
    number | "unassigned",
    { name: string; total: number; pending: number; inProgress: number; resolved: number; rejected: number }
  >();
  for (const d of departments) {
    deptBuckets.set(d.id, {
      name: d.name,
      total: 0,
      pending: 0,
      inProgress: 0,
      resolved: 0,
      rejected: 0,
    });
  }

  // Category buckets
  const catBuckets = new Map<
    number,
    { category: Category; count: number; resolved: number }
  >();
  for (const c of categories) {
    catBuckets.set(c.id, { category: c, count: 0, resolved: 0 });
  }

  // Monthly trend buckets
  const monthBuckets = new Map<
    string,
    { total: number; resolved: number; pending: number; inProgress: number; rejected: number }
  >();

  for (const row of rows) {
    if (row.status === "reported") reported += 1;
    else if (row.status === "acknowledged") acknowledged += 1;
    else if (row.status === "in_progress") inProgress += 1;
    else if (row.status === "resolved") resolved += 1;
    else if (row.status === "rejected") rejected += 1;

    if (row.resolved_at) {
      const diffMs = new Date(row.resolved_at).getTime() - new Date(row.created_at).getTime();
      if (diffMs >= 0) {
        resolvedDurationDaysSum += diffMs / (1000 * 60 * 60 * 24);
        resolvedWithTimestampCount += 1;
      }
    }

    // Department aggregation
    const dKey = row.department_id ?? "unassigned";
    const dBucket =
      deptBuckets.get(dKey) ??
      (() => {
        const created = {
          name: row.department?.name ?? "Unassigned",
          total: 0,
          pending: 0,
          inProgress: 0,
          resolved: 0,
          rejected: 0,
        };
        deptBuckets.set(dKey, created);
        return created;
      })();
    dBucket.total += 1;
    if (row.status === "reported" || row.status === "acknowledged") dBucket.pending += 1;
    else if (row.status === "in_progress") dBucket.inProgress += 1;
    else if (row.status === "resolved") dBucket.resolved += 1;
    else if (row.status === "rejected") dBucket.rejected += 1;

    // Category aggregation
    const cBucket = catBuckets.get(row.category_id);
    if (cBucket) {
      cBucket.count += 1;
      if (row.status === "resolved") cBucket.resolved += 1;
    }

    // Monthly aggregation (IST)
    const ym = toIstYearMonth(row.created_at);
    const mBucket = monthBuckets.get(ym) ?? {
      total: 0,
      resolved: 0,
      pending: 0,
      inProgress: 0,
      rejected: 0,
    };
    mBucket.total += 1;
    if (row.status === "reported" || row.status === "acknowledged") mBucket.pending += 1;
    else if (row.status === "in_progress") mBucket.inProgress += 1;
    else if (row.status === "resolved") mBucket.resolved += 1;
    else if (row.status === "rejected") mBucket.rejected += 1;
    monthBuckets.set(ym, mBucket);
  }

  const total = rows.length;
  const pending = reported + acknowledged;
  const resolutionRate = total > 0 ? Math.round((resolved / total) * 1000) / 10 : 0;
  const avgResolutionDays =
    !fromDate && !toDate
      ? allTimeStats.avg_resolution_days
      : resolvedWithTimestampCount > 0
        ? Math.round((resolvedDurationDaysSum / resolvedWithTimestampCount) * 10) / 10
        : null;

  const departmentDistribution: DepartmentAnalyticsRow[] = Array.from(deptBuckets.entries())
    .map(([key, b]) => ({
      departmentId: key === "unassigned" ? null : key,
      name: b.name,
      total: b.total,
      pending: b.pending,
      inProgress: b.inProgress,
      resolved: b.resolved,
      rejected: b.rejected,
      resolutionRate: b.total > 0 ? Math.round((b.resolved / b.total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  const categoryDistribution: CategoryAnalyticsRow[] = Array.from(catBuckets.values())
    .map(({ category, count, resolved: catResolved }) => ({
      categoryId: category.id,
      name: category.name,
      slug: category.slug,
      icon: category.icon,
      color: category.color,
      count,
      resolved: catResolved,
      sharePercent: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const monthKeys = buildMonthSeries(fromDate, toDate, Array.from(monthBuckets.keys()));
  const monthlyTrends: MonthlyTrendPoint[] = monthKeys.map((key) => {
    const b = monthBuckets.get(key) ?? { total: 0, resolved: 0, pending: 0, inProgress: 0, rejected: 0 };
    return {
      key,
      label: formatMonthLabel(key),
      total: b.total,
      resolved: b.resolved,
      pending: b.pending,
      inProgress: b.inProgress,
      rejected: b.rejected,
    };
  });

  const recentComplaints: AnalyticsRecentIssue[] = rows.slice(0, 12).map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    priority: r.priority,
    ward: r.ward,
    created_at: r.created_at,
    resolved_at: r.resolved_at,
    category: r.category,
    department: r.department,
  }));

  const wardSummary = computeWardSummaries(rows);
  const [officersSnapshot, feedbackAnalytics, slaAnalytics] = await Promise.all([
    getAdminOfficers(),
    getFeedbackAnalyticsSummary(fromDate, toDate),
    getSlaAnalyticsSummary(rows, fromDate, toDate),
  ]);

  return {
    isLive: true,
    fromDate,
    toDate,
    allTimeStats,
    totals: {
      total,
      pending,
      reported,
      acknowledged,
      inProgress,
      resolved,
      rejected,
      resolutionRate,
      avgResolutionDays,
    },
    departmentDistribution,
    categoryDistribution,
    monthlyTrends,
    wardSummary,
    officerPerformance: officersSnapshot.officers,
    feedbackAnalytics,
    slaAnalytics,
    recentComplaints,
  };
}

/**
 * Pure aggregator that computes ward/locality summaries and Ward Priority tiers
 * from real complaint rows using `ward`, `status`, `lat`, and `lng`.
 * Pending = `reported + acknowledged`. `in_progress`, `resolved`, and `rejected`
 * are counted separately and never increase pending priority.
 */
export function computeWardSummaries(
  rows: Array<{
    ward: string | null;
    status: IssueStatus;
    lat: number;
    lng: number;
    category?: { name: string } | null;
  }>,
): WardSummaryRow[] {
  const buckets = new Map<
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
      catCounts: Map<string, number>;
    }
  >();

  for (const row of rows) {
    const key = normalizeWardKey(row.ward);
    const displayName = normalizeWardDisplayName(row.ward);
    let b = buckets.get(key);
    if (!b) {
      b = {
        wardName: displayName,
        total: 0,
        reported: 0,
        acknowledged: 0,
        inProgress: 0,
        resolved: 0,
        rejected: 0,
        latSum: 0,
        lngSum: 0,
        coordCount: 0,
        catCounts: new Map(),
      };
      buckets.set(key, b);
    }

    b.total += 1;
    if (row.status === "reported") b.reported += 1;
    else if (row.status === "acknowledged") b.acknowledged += 1;
    else if (row.status === "in_progress") b.inProgress += 1;
    else if (row.status === "resolved") b.resolved += 1;
    else if (row.status === "rejected") b.rejected += 1;

    if (Number.isFinite(row.lat) && Number.isFinite(row.lng)) {
      b.latSum += row.lat;
      b.lngSum += row.lng;
      b.coordCount += 1;
    }

    const catName = row.category?.name;
    if (catName) {
      b.catCounts.set(catName, (b.catCounts.get(catName) ?? 0) + 1);
    }
  }

  return Array.from(buckets.entries())
    .map(([wardKey, b]) => {
      const pending = b.reported + b.acknowledged;
      const priority = getWardPriority(pending);
      const resolutionRate = b.total > 0 ? Math.round((b.resolved / b.total) * 100) : 0;

      let topCategory: string | null = null;
      let topCount = 0;
      for (const [cat, cnt] of b.catCounts.entries()) {
        if (cnt > topCount) {
          topCategory = cat;
          topCount = cnt;
        }
      }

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
        resolutionRate,
        priority,
        centerLat: b.coordCount > 0 ? Number((b.latSum / b.coordCount).toFixed(6)) : BHOPAL_CENTER[0],
        centerLng: b.coordCount > 0 ? Number((b.lngSum / b.coordCount).toFixed(6)) : BHOPAL_CENTER[1],
        topCategory,
      };
    })
    .sort((a, b) => {
      const rankDiff = WARD_PRIORITY_META[b.priority].rank - WARD_PRIORITY_META[a.priority].rank;
      if (rankDiff !== 0) return rankDiff;
      if (b.pending !== a.pending) return b.pending - a.pending;
      if (b.total !== a.total) return b.total - a.total;
      return a.wardName.localeCompare(b.wardName);
    });
}

/**
 * Fetches live ward-wise tracking data directly from Supabase for `/admin/wards`.
 * Reuses `public.issues`, `public.categories`, and `public.departments` with zero schema changes.
 */
export async function getAdminWardTracking(): Promise<AdminWardTrackingData> {
  if (!isSupabaseConfigured) {
    return {
      isLive: false,
      wardSummaries: [],
      issues: [],
      categories: [],
      departments: [],
    };
  }

  const supabase = await createClient();

  const [issuesRes, catsRes, deptsRes] = await Promise.all([
    supabase
      .from("issues")
      .select(ISSUE_SELECT)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("categories").select("id, name, slug, icon, color, default_department_id").order("id"),
    supabase.from("departments").select("id, name, description").order("id"),
  ]);

  const issues = (issuesRes.data ?? []) as unknown as IssueWithRelations[];
  const categories = (catsRes.data ?? []) as Category[];
  const departments = (deptsRes.data ?? []) as Department[];
  const wardSummaries = computeWardSummaries(issues);

  return {
    isLive: true,
    wardSummaries,
    issues,
    categories,
    departments,
  };
}

/**
 * Fetches all municipal officers, their department assignments, live workload & performance metrics,
 * and registered non-admin user profiles that an admin can promote to `officer`.
 * Gracefully detects when `0004_department_officers.sql` has not been executed yet.
 */
export async function getAdminOfficers(): Promise<AdminOfficersData> {
  if (!isSupabaseConfigured) {
    return {
      isLive: false,
      migrationPending: false,
      officers: [],
      departments: FALLBACK_DEPARTMENTS,
      candidates: [],
    };
  }

  const supabase = await createClient();

  const [deptsRes, officersRes, profilesRes] = await Promise.all([
    supabase.from("departments").select("id, name, description").order("id"),
    supabase
      .from("officers")
      .select("user_id, department_id, designation, is_active, created_at, department:departments(name)")
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name, role, created_at").order("created_at", { ascending: false }).limit(200),
  ]);

  const departments = (deptsRes.data ?? []) as Department[];

  if (officersRes.error) {
    const isMissingTable =
      officersRes.error.message.includes("officers") &&
      (officersRes.error.message.includes("schema cache") || officersRes.error.message.includes("does not exist"));
    return {
      isLive: true,
      migrationPending: isMissingTable,
      officers: [],
      departments,
      candidates: ((profilesRes.data ?? []) as Array<{ id: string; full_name: string; role: UserRole; created_at: string }>)
        .filter((p) => p.role !== "admin"),
    };
  }

  const allProfiles = (profilesRes.data ?? []) as Array<{
    id: string;
    full_name: string;
    role: UserRole;
    created_at: string;
  }>;
  const profileNameMap = new Map(allProfiles.map((p) => [p.id, p.full_name || "Municipal Officer"]));

  const rawOfficers = (officersRes.data ?? []) as unknown as Array<{
    user_id: string;
    department_id: number;
    designation: string;
    is_active: boolean;
    created_at: string;
    department: { name: string } | null;
  }>;

  const officerIds = rawOfficers.map((o) => o.user_id);

  // Fetch assigned issues for workload & performance calculations
  const workloadByOfficer = new Map<
    string,
    { total: number; pending: number; inProgress: number; resolved: number; rejected: number; resDaysSum: number; resDaysCount: number }
  >();

  if (officerIds.length > 0) {
    const { data: assignedIssues } = await supabase
      .from("issues")
      .select("assigned_officer_id, status, created_at, resolved_at")
      .in("assigned_officer_id", officerIds)
      .limit(2000);

    for (const row of (assignedIssues ?? []) as Array<{
      assigned_officer_id: string | null;
      status: IssueStatus;
      created_at: string;
      resolved_at: string | null;
    }>) {
      if (!row.assigned_officer_id) continue;
      let w = workloadByOfficer.get(row.assigned_officer_id);
      if (!w) {
        w = { total: 0, pending: 0, inProgress: 0, resolved: 0, rejected: 0, resDaysSum: 0, resDaysCount: 0 };
        workloadByOfficer.set(row.assigned_officer_id, w);
      }
      w.total += 1;
      if (row.status === "reported" || row.status === "acknowledged") w.pending += 1;
      else if (row.status === "in_progress") w.inProgress += 1;
      else if (row.status === "resolved") w.resolved += 1;
      else if (row.status === "rejected") w.rejected += 1;

      if (row.resolved_at) {
        const diffMs = new Date(row.resolved_at).getTime() - new Date(row.created_at).getTime();
        if (diffMs >= 0) {
          w.resDaysSum += diffMs / (1000 * 60 * 60 * 24);
          w.resDaysCount += 1;
        }
      }
    }
  }

  const officers: OfficerWorkloadRow[] = rawOfficers.map((o) => {
    const w = workloadByOfficer.get(o.user_id) ?? {
      total: 0,
      pending: 0,
      inProgress: 0,
      resolved: 0,
      rejected: 0,
      resDaysSum: 0,
      resDaysCount: 0,
    };
    return {
      user_id: o.user_id,
      full_name: profileNameMap.get(o.user_id) ?? "Municipal Officer",
      department_id: o.department_id,
      department_name: o.department?.name ?? "Department",
      designation: o.designation,
      is_active: o.is_active,
      created_at: o.created_at,
      assignedTotal: w.total,
      pending: w.pending,
      inProgress: w.inProgress,
      resolved: w.resolved,
      rejected: w.rejected,
      resolutionRate: w.total > 0 ? Math.round((w.resolved / w.total) * 100) : 0,
      avgResolutionDays:
        w.resDaysCount > 0 ? Math.round((w.resDaysSum / w.resDaysCount) * 10) / 10 : null,
    };
  });

  const officerSet = new Set(officerIds);
  const candidates = allProfiles.filter((p) => p.role !== "admin" && !officerSet.has(p.id));

  return {
    isLive: true,
    migrationPending: false,
    officers,
    departments,
    candidates,
  };
}

/**
 * Fetches ONLY complaints currently assigned to the logged-in officer (`assigned_officer_id = userId`),
 * along with signed evidence photo URLs (allowed strictly for assigned complaints by storage RLS).
 */
export async function getOfficerAssignedIssues(
  userId: string,
): Promise<{ issues: IssueWithRelations[]; migrationPending: boolean }> {
  if (!isSupabaseConfigured) {
    return { issues: [], migrationPending: false };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("issues")
    .select(ISSUE_SELECT)
    .eq("assigned_officer_id", userId)
    .order("updated_at", { ascending: false })
    .limit(200);

  if (error) {
    const missingCol =
      error.message.includes("assigned_officer_id") &&
      (error.message.includes("schema cache") || error.message.includes("does not exist"));
    return { issues: [], migrationPending: missingCol };
  }

  const rawIssues = (data ?? []) as unknown as IssueWithRelations[];
  const signed = await attachSignedPhotoUrls(supabase, rawIssues, true);
  return { issues: signed, migrationPending: false };
}

function emptyFeedbackSummary(migrationPending = false): FeedbackAnalyticsSummary {
  return {
    migrationPending,
    totalCount: 0,
    avgRating: null,
    fiveStarCount: 0,
    lowRatingCount: 0,
    distribution: ([5, 4, 3, 2, 1] as const).map((rating) => ({ rating, count: 0, percent: 0 })),
    departmentSatisfaction: [],
  };
}

function isMissingFeedbackTable(err: { message?: string } | null | undefined): boolean {
  if (!err?.message) return false;
  return (
    err.message.includes("complaint_feedback") &&
    (err.message.includes("schema cache") || err.message.includes("does not exist"))
  );
}

/**
 * Fetches feedback for a single complaint (RLS restricts access strictly to the complaint owner or admin).
 */
export async function getComplaintFeedback(
  complaintId: string,
): Promise<{ feedback: ComplaintFeedback | null; migrationPending: boolean }> {
  if (!isSupabaseConfigured) {
    return { feedback: null, migrationPending: false };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("complaint_feedback")
    .select("id, complaint_id, citizen_id, rating, comment, created_at, updated_at")
    .eq("complaint_id", complaintId)
    .maybeSingle();

  if (error) {
    return { feedback: null, migrationPending: isMissingFeedbackTable(error) };
  }

  return { feedback: (data as ComplaintFeedback | null) ?? null, migrationPending: false };
}

/**
 * Computes live citizen satisfaction metrics (average rating, 1–5 star distribution,
 * and department-wise average satisfaction) from `public.complaint_feedback` for `/admin/analytics`.
 */
export async function getFeedbackAnalyticsSummary(
  fromDate: string | null = null,
  toDate: string | null = null,
): Promise<FeedbackAnalyticsSummary> {
  if (!isSupabaseConfigured) {
    return emptyFeedbackSummary(false);
  }

  const supabase = await createClient();
  let query = supabase
    .from("complaint_feedback")
    .select("rating, created_at, complaint:issues(department_id, department:departments(id, name))")
    .limit(2000);

  if (fromDate && DATE_RE.test(fromDate)) {
    query = query.gte("created_at", `${fromDate}T00:00:00+05:30`);
  }
  if (toDate && DATE_RE.test(toDate)) {
    query = query.lte("created_at", `${toDate}T23:59:59.999+05:30`);
  }

  const { data, error } = await query;
  if (error) {
    return emptyFeedbackSummary(isMissingFeedbackTable(error));
  }

  type RawRow = {
    rating: number;
    created_at: string;
    complaint: {
      department_id: number | null;
      department: { id: number; name: string } | null;
    } | null;
  };

  const rows = (data ?? []) as unknown as RawRow[];
  const totalCount = rows.length;
  if (totalCount === 0) {
    return emptyFeedbackSummary(false);
  }

  let ratingSum = 0;
  let fiveStarCount = 0;
  let lowRatingCount = 0;
  const distCounts: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const deptMap = new Map<
    number | "unassigned",
    { departmentName: string; count: number; sum: number; fiveStar: number; low: number }
  >();

  for (const r of rows) {
    const val = Math.min(5, Math.max(1, Number(r.rating))) as 1 | 2 | 3 | 4 | 5;
    ratingSum += val;
    distCounts[val] += 1;
    if (val === 5) fiveStarCount += 1;
    if (val <= 2) lowRatingCount += 1;

    const dId = r.complaint?.department_id ?? "unassigned";
    const dName = r.complaint?.department?.name ?? "Unassigned";
    let d = deptMap.get(dId);
    if (!d) {
      d = { departmentName: dName, count: 0, sum: 0, fiveStar: 0, low: 0 };
      deptMap.set(dId, d);
    }
    d.count += 1;
    d.sum += val;
    if (val === 5) d.fiveStar += 1;
    if (val <= 2) d.low += 1;
  }

  const avgRating = Math.round((ratingSum / totalCount) * 100) / 100;
  const distribution = ([5, 4, 3, 2, 1] as const).map((rating) => ({
    rating,
    count: distCounts[rating],
    percent: Math.round((distCounts[rating] / totalCount) * 100),
  }));

  const departmentSatisfaction: DepartmentSatisfactionRow[] = Array.from(deptMap.entries())
    .map(([key, b]) => ({
      departmentId: key === "unassigned" ? null : key,
      departmentName: b.departmentName,
      count: b.count,
      avgRating: Math.round((b.sum / b.count) * 100) / 100,
      fiveStarCount: b.fiveStar,
      lowRatingCount: b.low,
    }))
    .sort((a, b) => b.avgRating - a.avgRating || b.count - a.count);

  return {
    migrationPending: false,
    totalCount,
    avgRating,
    fiveStarCount,
    lowRatingCount,
    distribution,
    departmentSatisfaction,
  };
}

/**
 * Fetches live citizen feedback for `/admin/feedback` with department, rating, date-range filters,
 * and pagination. Intentionally omits all private citizen identity columns.
 */
export async function getAdminFeedback(opts?: {
  departmentId?: string | null;
  rating?: string | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  pageSize?: number;
}): Promise<AdminFeedbackPageData> {
  const pageSize = Math.min(50, Math.max(5, opts?.pageSize ?? 12));
  const requestedPage = Math.max(1, opts?.page ?? 1);

  if (!isSupabaseConfigured) {
    return {
      isLive: false,
      migrationPending: false,
      departments: FALLBACK_DEPARTMENTS,
      summary: { totalCount: 0, avgRating: null, fiveStarCount: 0, lowRatingCount: 0 },
      items: [],
      totalFiltered: 0,
      page: 1,
      pageSize,
      totalPages: 1,
    };
  }

  const supabase = await createClient();
  const fromDate = opts?.from && DATE_RE.test(opts.from) ? opts.from : null;
  const toDate = opts?.to && DATE_RE.test(opts.to) ? opts.to : null;

  let fbQuery = supabase
    .from("complaint_feedback")
    .select(
      "id, complaint_id, rating, comment, created_at, complaint:issues(title, department_id, department:departments(id, name))",
    )
    .order("created_at", { ascending: false })
    .limit(1000);

  if (fromDate) {
    fbQuery = fbQuery.gte("created_at", `${fromDate}T00:00:00+05:30`);
  }
  if (toDate) {
    fbQuery = fbQuery.lte("created_at", `${toDate}T23:59:59.999+05:30`);
  }

  const [deptsRes, fbRes] = await Promise.all([
    supabase.from("departments").select("id, name, description").order("id"),
    fbQuery,
  ]);

  const departments = (deptsRes.data ?? []) as Department[];

  if (fbRes.error) {
    return {
      isLive: true,
      migrationPending: isMissingFeedbackTable(fbRes.error),
      departments,
      summary: { totalCount: 0, avgRating: null, fiveStarCount: 0, lowRatingCount: 0 },
      items: [],
      totalFiltered: 0,
      page: 1,
      pageSize,
      totalPages: 1,
    };
  }

  type RawFbRow = {
    id: string;
    complaint_id: string;
    rating: number;
    comment: string | null;
    created_at: string;
    complaint: {
      title: string;
      department_id: number | null;
      department: { id: number; name: string } | null;
    } | null;
  };

  const allRows: AdminFeedbackRow[] = ((fbRes.data ?? []) as unknown as RawFbRow[]).map((r) => ({
    id: r.id,
    complaint_id: r.complaint_id,
    complaint_title: r.complaint?.title ?? "Civic complaint",
    department_id: r.complaint?.department_id ?? null,
    department_name: r.complaint?.department?.name ?? "Unassigned",
    rating: Number(r.rating),
    comment: r.comment,
    created_at: r.created_at,
  }));

  // Filter by department & rating
  const deptFilter = opts?.departmentId && opts.departmentId !== "all" ? opts.departmentId : null;
  const ratingFilter = opts?.rating && opts.rating !== "all" ? opts.rating : null;

  const filtered = allRows.filter((row) => {
    if (deptFilter) {
      if (deptFilter === "unassigned" && row.department_id !== null) return false;
      if (deptFilter !== "unassigned" && String(row.department_id) !== deptFilter) return false;
    }
    if (ratingFilter) {
      if (ratingFilter === "low" && row.rating > 2) return false;
      if (ratingFilter !== "low" && String(row.rating) !== ratingFilter) return false;
    }
    return true;
  });

  // Compute summary stats over filtered feedback (so KPIs reflect active filters)
  const totalCount = filtered.length;
  let sum = 0;
  let fiveStarCount = 0;
  let lowRatingCount = 0;
  for (const r of filtered) {
    sum += r.rating;
    if (r.rating === 5) fiveStarCount += 1;
    if (r.rating <= 2) lowRatingCount += 1;
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(requestedPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const items = filtered.slice(startIdx, startIdx + pageSize);

  return {
    isLive: true,
    migrationPending: false,
    departments,
    summary: {
      totalCount,
      avgRating: totalCount > 0 ? Math.round((sum / totalCount) * 100) / 100 : null,
      fiveStarCount,
      lowRatingCount,
    },
    items,
    totalFiltered: totalCount,
    page: safePage,
    pageSize,
    totalPages,
  };
}

function isMissingSlaTable(err: { message?: string } | null | undefined): boolean {
  if (!err?.message) return false;
  return (
    (err.message.includes("sla_rules") ||
      err.message.includes("sla_escalations") ||
      err.message.includes("sla_job_runs") ||
      err.message.includes("sla_due_at")) &&
    (err.message.includes("schema cache") || err.message.includes("does not exist"))
  );
}

/**
 * Fetches live SLA configuration rules from `public.sla_rules`.
 * Falls back gracefully to `FALLBACK_SLA_RULES` with `migrationPending: true` until migration 0006 is run.
 */
export async function getSlaRules(): Promise<{ rules: SlaRule[]; migrationPending: boolean }> {
  if (!isSupabaseConfigured) {
    return { rules: FALLBACK_SLA_RULES, migrationPending: false };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("sla_rules").select("*");

  if (error) {
    return { rules: FALLBACK_SLA_RULES, migrationPending: isMissingSlaTable(error) };
  }

  const order: Record<IssuePriority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const rows = ((data ?? []) as SlaRule[]).sort((a, b) => order[a.priority] - order[b.priority]);
  return {
    rules: rows.length > 0 ? rows : FALLBACK_SLA_RULES,
    migrationPending: false,
  };
}

async function getSlaAnalyticsSummary(
  rows: Array<{
    id: string;
    status: IssueStatus;
    priority: IssuePriority;
    department_id: number | null;
    created_at: string;
    updated_at?: string | null;
    resolved_at: string | null;
    department: Pick<Department, "id" | "name"> | null;
  }>,
  fromDate: string | null,
  toDate: string | null,
): Promise<SlaAnalyticsSummary> {
  const { rules, migrationPending } = await getSlaRules();
  const rulesMap = buildSlaRulesMap(rules);

  // Pull SLA columns + escalation history when migration 0006 is live
  const slaFieldsById = new Map<
    string,
    {
      sla_started_at: string | null;
      sla_due_at: string | null;
      sla_closed_at: string | null;
      sla_breached: boolean;
      escalation_level: number;
      escalated_at: string | null;
    }
  >();
  const escalationMonthCounts = new Map<string, number>();

  if (isSupabaseConfigured && !migrationPending) {
    const supabase = await createClient();
    const issueIds = rows.map((r) => r.id);

    let escQuery = supabase
      .from("sla_escalations")
      .select("created_at")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (fromDate && DATE_RE.test(fromDate)) {
      escQuery = escQuery.gte("created_at", `${fromDate}T00:00:00+05:30`);
    }
    if (toDate && DATE_RE.test(toDate)) {
      escQuery = escQuery.lte("created_at", `${toDate}T23:59:59.999+05:30`);
    }

    const [slaColsRes, escRes] = await Promise.all([
      issueIds.length > 0
        ? supabase
            .from("issues")
            .select("id, sla_started_at, sla_due_at, sla_closed_at, sla_breached, escalation_level, escalated_at")
            .in("id", issueIds.slice(0, 500))
        : Promise.resolve({ data: [], error: null }),
      escQuery,
    ]);

    if (!slaColsRes.error && slaColsRes.data) {
      for (const s of slaColsRes.data as Array<{
        id: string;
        sla_started_at: string | null;
        sla_due_at: string | null;
        sla_closed_at: string | null;
        sla_breached: boolean;
        escalation_level: number;
        escalated_at: string | null;
      }>) {
        slaFieldsById.set(s.id, s);
      }
    }

    if (!escRes.error && escRes.data) {
      for (const e of escRes.data as Array<{ created_at: string }>) {
        const ym = toIstYearMonth(e.created_at);
        escalationMonthCounts.set(ym, (escalationMonthCounts.get(ym) ?? 0) + 1);
      }
    }
  }

  let resolvedOnTime = 0;
  let resolvedLate = 0;
  let activeTotal = 0;
  let onTrack = 0;
  let dueSoon = 0;
  let overdue = 0;
  let breached = 0;
  let escalated = 0;

  const deptBuckets = new Map<
    number | "unassigned",
    {
      departmentName: string;
      total: number;
      active: number;
      onTrack: number;
      dueSoon: number;
      overdueOrBreached: number;
      resolvedOnTime: number;
      resolvedLate: number;
    }
  >();

  for (const r of rows) {
    const extra = slaFieldsById.get(r.id);
    const computed = computeIssueSla(
      {
        status: r.status,
        priority: r.priority,
        created_at: r.created_at,
        updated_at: r.updated_at,
        resolved_at: r.resolved_at,
        sla_started_at: extra?.sla_started_at,
        sla_due_at: extra?.sla_due_at,
        sla_closed_at: extra?.sla_closed_at,
        sla_breached: extra?.sla_breached,
        escalation_level: extra?.escalation_level,
        escalated_at: extra?.escalated_at,
      },
      rulesMap,
    );

    if (computed.isActive) activeTotal += 1;
    if (computed.status === "on_track") onTrack += 1;
    else if (computed.status === "due_soon") dueSoon += 1;
    else if (computed.status === "overdue") overdue += 1;
    else if (computed.status === "breached") breached += 1;
    else if (computed.status === "resolved_on_time") resolvedOnTime += 1;
    else if (computed.status === "resolved_late") resolvedLate += 1;
    if (computed.escalationLevel > 0) escalated += 1;

    const dKey = r.department_id ?? "unassigned";
    const dName = r.department?.name ?? "Unassigned";
    let d = deptBuckets.get(dKey);
    if (!d) {
      d = {
        departmentName: dName,
        total: 0,
        active: 0,
        onTrack: 0,
        dueSoon: 0,
        overdueOrBreached: 0,
        resolvedOnTime: 0,
        resolvedLate: 0,
      };
      deptBuckets.set(dKey, d);
    }
    d.total += 1;
    if (computed.isActive) d.active += 1;
    if (computed.status === "on_track") d.onTrack += 1;
    else if (computed.status === "due_soon") d.dueSoon += 1;
    else if (computed.status === "overdue" || computed.status === "breached") d.overdueOrBreached += 1;
    else if (computed.status === "resolved_on_time") d.resolvedOnTime += 1;
    else if (computed.status === "resolved_late") d.resolvedLate += 1;
  }

  const totalEvaluated = resolvedOnTime + resolvedLate + activeTotal;
  const compliantCount = resolvedOnTime + onTrack + dueSoon;
  const compliancePercent =
    resolvedOnTime + resolvedLate > 0
      ? Math.round((resolvedOnTime / (resolvedOnTime + resolvedLate)) * 100)
      : totalEvaluated > 0
        ? Math.round((compliantCount / totalEvaluated) * 100)
        : 100;

  const departmentCompliance: DepartmentSlaRow[] = Array.from(deptBuckets.entries())
    .map(([key, d]) => {
      const resolvedSum = d.resolvedOnTime + d.resolvedLate;
      const evalSum = resolvedSum + d.active;
      const comp =
        resolvedSum > 0
          ? Math.round((d.resolvedOnTime / resolvedSum) * 100)
          : evalSum > 0
            ? Math.round(((d.onTrack + d.dueSoon) / evalSum) * 100)
            : 100;
      return {
        departmentId: key === "unassigned" ? null : key,
        departmentName: d.departmentName,
        total: d.total,
        active: d.active,
        onTrack: d.onTrack,
        dueSoon: d.dueSoon,
        overdueOrBreached: d.overdueOrBreached,
        resolvedOnTime: d.resolvedOnTime,
        resolvedLate: d.resolvedLate,
        compliancePercent: comp,
      };
    })
    .sort((a, b) => b.overdueOrBreached - a.overdueOrBreached || a.compliancePercent - b.compliancePercent);

  const monthKeys = buildMonthSeries(fromDate, toDate, Array.from(escalationMonthCounts.keys()));
  const escalationTrends = monthKeys.map((key) => ({
    key,
    label: formatMonthLabel(key),
    count: escalationMonthCounts.get(key) ?? 0,
  }));

  return {
    migrationPending,
    compliancePercent,
    resolvedOnTime,
    resolvedLate,
    activeTotal,
    onTrack,
    dueSoon,
    overdue,
    breached,
    escalated,
    departmentCompliance,
    escalationTrends,
  };
}

/**
 * Fetches complete live SLA & Escalation monitoring data for `/admin/sla`.
 */
export async function getAdminSlaDashboard(opts?: {
  departmentId?: string | null;
  priority?: string | null;
  status?: string | null;
  from?: string | null;
  to?: string | null;
}): Promise<AdminSlaPageData> {
  const { rules, migrationPending } = await getSlaRules();
  const rulesMap = buildSlaRulesMap(rules);

  if (!isSupabaseConfigured) {
    return {
      isLive: false,
      migrationPending: false,
      rules,
      departments: FALLBACK_DEPARTMENTS,
      summary: {
        activeTotal: 0,
        onTrack: 0,
        dueSoon: 0,
        overdue: 0,
        breached: 0,
        escalated: 0,
        resolvedOnTime: 0,
        resolvedLate: 0,
        compliancePercent: 100,
      },
      issues: [],
      escalations: [],
      jobRuns: [],
      departmentPerformance: [],
      officerPerformance: [],
    };
  }

  const supabase = await createClient();
  const fromDate = opts?.from && DATE_RE.test(opts.from) ? opts.from : null;
  const toDate = opts?.to && DATE_RE.test(opts.to) ? opts.to : null;

  let issuesQuery = supabase
    .from("issues")
    .select(ISSUE_SELECT)
    .order("created_at", { ascending: false })
    .limit(500);

  if (fromDate) issuesQuery = issuesQuery.gte("created_at", `${fromDate}T00:00:00+05:30`);
  if (toDate) issuesQuery = issuesQuery.lte("created_at", `${toDate}T23:59:59.999+05:30`);
  if (opts?.priority && opts.priority !== "all") {
    issuesQuery = issuesQuery.eq("priority", opts.priority);
  }
  if (opts?.status && opts.status !== "all") {
    issuesQuery = issuesQuery.eq("status", opts.status);
  }
  if (opts?.departmentId && opts.departmentId !== "all") {
    if (opts.departmentId === "unassigned") {
      issuesQuery = issuesQuery.is("department_id", null);
    } else if (/^\d+$/.test(opts.departmentId)) {
      issuesQuery = issuesQuery.eq("department_id", Number(opts.departmentId));
    }
  }

  const [deptsRes, issuesRes, officersData, escRes, jobsRes] = await Promise.all([
    supabase.from("departments").select("id, name, description").order("id"),
    issuesQuery,
    getAdminOfficers(),
    migrationPending
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("sla_escalations")
          .select(
            "id, issue_id, escalation_level, escalated_to_authority, reason, overdue_hours, triggered_by, created_at, issue:issues(title, priority, department:departments(name))",
          )
          .order("created_at", { ascending: false })
          .limit(50),
    migrationPending
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("sla_job_runs")
          .select("*")
          .order("started_at", { ascending: false })
          .limit(10),
  ]);

  const departments = (deptsRes.data ?? []) as Department[];
  const issues = (issuesRes.data ?? []) as unknown as IssueWithRelations[];

  // Summary, Department SLA, and Officer SLA aggregation
  let activeTotal = 0;
  let onTrack = 0;
  let dueSoon = 0;
  let overdue = 0;
  let breached = 0;
  let escalated = 0;
  let resolvedOnTime = 0;
  let resolvedLate = 0;

  const deptMap = new Map<
    number | "unassigned",
    {
      departmentName: string;
      total: number;
      active: number;
      onTrack: number;
      dueSoon: number;
      overdueOrBreached: number;
      resolvedOnTime: number;
      resolvedLate: number;
    }
  >();

  const officerNameMap = new Map(
    officersData.officers.map((o) => [o.user_id, { name: o.full_name, dept: o.department_name }]),
  );
  const officerMap = new Map<
    string,
    {
      officerName: string;
      departmentName: string;
      total: number;
      active: number;
      overdueOrBreached: number;
      resolvedOnTime: number;
      resolvedLate: number;
    }
  >();

  for (const iss of issues) {
    const c = computeIssueSla(iss, rulesMap);
    if (c.isActive) activeTotal += 1;
    if (c.status === "on_track") onTrack += 1;
    else if (c.status === "due_soon") dueSoon += 1;
    else if (c.status === "overdue") overdue += 1;
    else if (c.status === "breached") breached += 1;
    else if (c.status === "resolved_on_time") resolvedOnTime += 1;
    else if (c.status === "resolved_late") resolvedLate += 1;
    if (c.escalationLevel > 0) escalated += 1;

    // Department bucket
    const dKey = iss.department_id ?? "unassigned";
    let d = deptMap.get(dKey);
    if (!d) {
      d = {
        departmentName: iss.department?.name ?? "Unassigned",
        total: 0,
        active: 0,
        onTrack: 0,
        dueSoon: 0,
        overdueOrBreached: 0,
        resolvedOnTime: 0,
        resolvedLate: 0,
      };
      deptMap.set(dKey, d);
    }
    d.total += 1;
    if (c.isActive) d.active += 1;
    if (c.status === "on_track") d.onTrack += 1;
    else if (c.status === "due_soon") d.dueSoon += 1;
    else if (c.status === "overdue" || c.status === "breached") d.overdueOrBreached += 1;
    else if (c.status === "resolved_on_time") d.resolvedOnTime += 1;
    else if (c.status === "resolved_late") d.resolvedLate += 1;

    // Officer bucket
    if (iss.assigned_officer_id) {
      const info = officerNameMap.get(iss.assigned_officer_id);
      let o = officerMap.get(iss.assigned_officer_id);
      if (!o) {
        o = {
          officerName: info?.name ?? "Assigned Officer",
          departmentName: info?.dept ?? iss.department?.name ?? "BMC",
          total: 0,
          active: 0,
          overdueOrBreached: 0,
          resolvedOnTime: 0,
          resolvedLate: 0,
        };
        officerMap.set(iss.assigned_officer_id, o);
      }
      o.total += 1;
      if (c.isActive) o.active += 1;
      if (c.status === "overdue" || c.status === "breached") o.overdueOrBreached += 1;
      if (c.status === "resolved_on_time") o.resolvedOnTime += 1;
      if (c.status === "resolved_late") o.resolvedLate += 1;
    }
  }

  const resolvedSum = resolvedOnTime + resolvedLate;
  const compliancePercent =
    resolvedSum > 0
      ? Math.round((resolvedOnTime / resolvedSum) * 100)
      : activeTotal > 0
        ? Math.round(((onTrack + dueSoon) / activeTotal) * 100)
        : 100;

  const departmentPerformance: DepartmentSlaRow[] = Array.from(deptMap.entries())
    .map(([key, d]) => {
      const rSum = d.resolvedOnTime + d.resolvedLate;
      const comp =
        rSum > 0
          ? Math.round((d.resolvedOnTime / rSum) * 100)
          : d.active > 0
            ? Math.round(((d.onTrack + d.dueSoon) / d.active) * 100)
            : 100;
      return {
        departmentId: key === "unassigned" ? null : key,
        departmentName: d.departmentName,
        total: d.total,
        active: d.active,
        onTrack: d.onTrack,
        dueSoon: d.dueSoon,
        overdueOrBreached: d.overdueOrBreached,
        resolvedOnTime: d.resolvedOnTime,
        resolvedLate: d.resolvedLate,
        compliancePercent: comp,
      };
    })
    .sort((a, b) => b.overdueOrBreached - a.overdueOrBreached || a.compliancePercent - b.compliancePercent);

  const officerPerformance: OfficerSlaRow[] = Array.from(officerMap.entries())
    .map(([officerId, o]) => {
      const rSum = o.resolvedOnTime + o.resolvedLate;
      const comp =
        rSum > 0
          ? Math.round((o.resolvedOnTime / rSum) * 100)
          : o.active > 0
            ? Math.round(((o.active - o.overdueOrBreached) / o.active) * 100)
            : 100;
      return {
        officerId,
        officerName: o.officerName,
        departmentName: o.departmentName,
        total: o.total,
        active: o.active,
        overdueOrBreached: o.overdueOrBreached,
        resolvedOnTime: o.resolvedOnTime,
        resolvedLate: o.resolvedLate,
        compliancePercent: comp,
      };
    })
    .sort((a, b) => b.overdueOrBreached - a.overdueOrBreached || a.compliancePercent - b.compliancePercent);

  const escalations: SlaEscalationLog[] = (
    (escRes.data ?? []) as unknown as Array<{
      id: string;
      issue_id: string;
      escalation_level: number;
      escalated_to_authority: string;
      reason: string;
      overdue_hours: number;
      triggered_by: string;
      created_at: string;
      issue: { title: string; priority: IssuePriority; department: { name: string } | null } | null;
    }>
  ).map((e) => ({
    id: e.id,
    issue_id: e.issue_id,
    issue_title: e.issue?.title ?? "Civic complaint",
    department_name: e.issue?.department?.name ?? "BMC",
    priority: e.issue?.priority ?? "medium",
    escalation_level: Number(e.escalation_level),
    escalated_to_authority: e.escalated_to_authority,
    reason: e.reason,
    overdue_hours: Number(e.overdue_hours),
    triggered_by: e.triggered_by,
    created_at: e.created_at,
  }));

  const jobRuns = ((jobsRes.data ?? []) as SlaJobRunRow[]);

  return {
    isLive: true,
    migrationPending,
    rules,
    departments,
    summary: {
      activeTotal,
      onTrack,
      dueSoon,
      overdue,
      breached,
      escalated,
      resolvedOnTime,
      resolvedLate,
      compliancePercent,
    },
    issues,
    escalations,
    jobRuns,
    departmentPerformance,
    officerPerformance,
  };
}
