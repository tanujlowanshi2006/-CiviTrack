export type IssueStatus = "reported" | "acknowledged" | "in_progress" | "resolved" | "rejected";
export type IssuePriority = "low" | "medium" | "high" | "critical";
export type UserRole = "citizen" | "officer" | "admin";

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  color: string | null;
  default_department_id: number | null;
}

export interface Department {
  id: number;
  name: string;
  description: string | null;
}

export interface Issue {
  id: string;
  reporter_id: string;
  category_id: number;
  department_id: number | null;
  assigned_officer_id?: string | null;
  assigned_at?: string | null;
  assigned_by?: string | null;
  sla_started_at?: string | null;
  sla_due_at?: string | null;
  sla_closed_at?: string | null;
  sla_breached?: boolean | null;
  escalation_level?: number | null;
  escalated_at?: string | null;
  title: string;
  description: string;
  photo_url: string | null;
  lat: number;
  lng: number;
  address: string | null;
  ward: string | null;
  status: IssueStatus;
  priority: IssuePriority;
  resolution_note: string | null;
  resolution_photo_url: string | null;
  upvote_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

/** Issue joined with lookup tables, as returned by list queries */
export interface IssueWithRelations extends Issue {
  category: Pick<Category, "id" | "name" | "slug" | "color"> | null;
  department: Pick<Department, "id" | "name"> | null;
}

export interface StatusHistoryEntry {
  id: string;
  issue_id: string;
  old_status: IssueStatus | null;
  new_status: IssueStatus;
  note: string | null;
  changed_by: string | null;
  changed_at: string;
  actor?: Pick<Profile, "full_name" | "role"> | null;
}

export interface CitizenNotification {
  id: string;
  user_id: string;
  issue_id: string;
  issue_title: string;
  old_status: IssueStatus | null;
  new_status: IssueStatus;
  note: string | null;
  notification_type?: "status_change" | "sla_overdue" | "sla_escalation";
  escalation_id?: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface CommentWithAuthor {
  id: string;
  issue_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author: Pick<Profile, "full_name" | "role"> | null;
}

export interface IssueStats {
  total: number;
  open: number;
  resolved: number;
  rejected: number;
  avg_resolution_days: number | null;
}

export interface DepartmentAnalyticsRow {
  departmentId: number | null;
  name: string;
  total: number;
  pending: number;
  inProgress: number;
  resolved: number;
  rejected: number;
  resolutionRate: number;
}

export interface CategoryAnalyticsRow {
  categoryId: number;
  name: string;
  slug: string;
  icon: string | null;
  color: string | null;
  count: number;
  resolved: number;
  sharePercent: number;
}

export interface MonthlyTrendPoint {
  /** YYYY-MM key */
  key: string;
  /** Short readable label e.g. "Dec '26" */
  label: string;
  total: number;
  resolved: number;
  pending: number;
  inProgress: number;
  rejected: number;
}

export interface AnalyticsRecentIssue {
  id: string;
  title: string;
  status: IssueStatus;
  priority: IssuePriority;
  ward: string | null;
  created_at: string;
  resolved_at: string | null;
  category: Pick<Category, "id" | "name" | "slug" | "icon" | "color"> | null;
  department: Pick<Department, "id" | "name"> | null;
}

export type WardPriorityLevel = "clear" | "normal" | "medium" | "high" | "critical";

export interface WardSummaryRow {
  wardKey: string;
  wardName: string;
  total: number;
  pending: number;
  reported: number;
  acknowledged: number;
  inProgress: number;
  resolved: number;
  rejected: number;
  resolutionRate: number;
  priority: WardPriorityLevel;
  centerLat: number;
  centerLng: number;
  topCategory: string | null;
}

export interface AdminWardTrackingData {
  isLive: boolean;
  wardSummaries: WardSummaryRow[];
  issues: IssueWithRelations[];
  categories: Category[];
  departments: Department[];
}

export interface OfficerProfile {
  user_id: string;
  full_name: string;
  department_id: number;
  department_name: string;
  designation: string;
  is_active: boolean;
  created_at: string;
}

export interface OfficerWorkloadRow extends OfficerProfile {
  assignedTotal: number;
  pending: number;
  inProgress: number;
  resolved: number;
  rejected: number;
  resolutionRate: number;
  avgResolutionDays: number | null;
}

export interface AdminOfficersData {
  isLive: boolean;
  migrationPending: boolean;
  officers: OfficerWorkloadRow[];
  departments: Department[];
  candidates: Array<{
    id: string;
    full_name: string;
    role: UserRole;
    created_at: string;
  }>;
}

export interface ComplaintFeedback {
  id: string;
  complaint_id: string;
  citizen_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminFeedbackRow {
  id: string;
  complaint_id: string;
  complaint_title: string;
  department_id: number | null;
  department_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface DepartmentSatisfactionRow {
  departmentId: number | null;
  departmentName: string;
  count: number;
  avgRating: number;
  fiveStarCount: number;
  lowRatingCount: number;
}

export interface FeedbackAnalyticsSummary {
  migrationPending: boolean;
  totalCount: number;
  avgRating: number | null;
  fiveStarCount: number;
  lowRatingCount: number;
  /** Counts for ratings 1..5 */
  distribution: Array<{ rating: 1 | 2 | 3 | 4 | 5; count: number; percent: number }>;
  departmentSatisfaction: DepartmentSatisfactionRow[];
}

export interface AdminFeedbackPageData {
  isLive: boolean;
  migrationPending: boolean;
  departments: Department[];
  summary: {
    totalCount: number;
    avgRating: number | null;
    fiveStarCount: number;
    lowRatingCount: number;
  };
  items: AdminFeedbackRow[];
  totalFiltered: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type SlaStatus =
  | "on_track"
  | "due_soon"
  | "overdue"
  | "breached"
  | "resolved_on_time"
  | "resolved_late"
  | "closed_rejected";

export interface SlaRule {
  priority: IssuePriority;
  label: string;
  resolution_hours: number;
  due_soon_threshold_hours: number;
  escalation_interval_hours: number;
  max_escalation_level: number;
  l1_authority: string;
  l2_authority: string;
  l3_authority: string;
  updated_at: string;
}

export interface SlaEscalationLog {
  id: string;
  issue_id: string;
  issue_title: string;
  department_name: string;
  priority: IssuePriority;
  escalation_level: number;
  escalated_to_authority: string;
  reason: string;
  overdue_hours: number;
  triggered_by: string;
  created_at: string;
}

export interface SlaJobRunRow {
  id: string;
  triggered_by: string;
  status: "running" | "succeeded" | "failed";
  checked_count: number;
  breached_marked: number;
  escalations_created: number;
  notifications_sent: number;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface DepartmentSlaRow {
  departmentId: number | null;
  departmentName: string;
  total: number;
  active: number;
  onTrack: number;
  dueSoon: number;
  overdueOrBreached: number;
  resolvedOnTime: number;
  resolvedLate: number;
  compliancePercent: number;
}

export interface OfficerSlaRow {
  officerId: string;
  officerName: string;
  departmentName: string;
  total: number;
  active: number;
  overdueOrBreached: number;
  resolvedOnTime: number;
  resolvedLate: number;
  compliancePercent: number;
}

export interface SlaAnalyticsSummary {
  migrationPending: boolean;
  compliancePercent: number;
  resolvedOnTime: number;
  resolvedLate: number;
  activeTotal: number;
  onTrack: number;
  dueSoon: number;
  overdue: number;
  breached: number;
  escalated: number;
  departmentCompliance: DepartmentSlaRow[];
  escalationTrends: Array<{ key: string; label: string; count: number }>;
}

export interface AdminSlaPageData {
  isLive: boolean;
  migrationPending: boolean;
  rules: SlaRule[];
  departments: Department[];
  summary: {
    activeTotal: number;
    onTrack: number;
    dueSoon: number;
    overdue: number;
    breached: number;
    escalated: number;
    resolvedOnTime: number;
    resolvedLate: number;
    compliancePercent: number;
  };
  issues: IssueWithRelations[];
  escalations: SlaEscalationLog[];
  jobRuns: SlaJobRunRow[];
  departmentPerformance: DepartmentSlaRow[];
  officerPerformance: OfficerSlaRow[];
}

export interface AdminAnalyticsData {
  /** True when live Supabase is connected; false only if .env.local is unconfigured */
  isLive: boolean;
  /** Applied date filter bounds (YYYY-MM-DD) or null when unfiltered */
  fromDate: string | null;
  toDate: string | null;
  /** Overall all-time baseline directly from `public.issue_stats` view */
  allTimeStats: IssueStats;
  /** Counts for the selected date range */
  totals: {
    total: number;
    pending: number;
    reported: number;
    acknowledged: number;
    inProgress: number;
    resolved: number;
    rejected: number;
    resolutionRate: number;
    avgResolutionDays: number | null;
  };
  departmentDistribution: DepartmentAnalyticsRow[];
  categoryDistribution: CategoryAnalyticsRow[];
  monthlyTrends: MonthlyTrendPoint[];
  wardSummary: WardSummaryRow[];
  officerPerformance: OfficerWorkloadRow[];
  feedbackAnalytics: FeedbackAnalyticsSummary;
  slaAnalytics: SlaAnalyticsSummary;
  recentComplaints: AnalyticsRecentIssue[];
}

/** Standard return shape for form Server Actions used with useActionState */
export interface FormState {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
}
