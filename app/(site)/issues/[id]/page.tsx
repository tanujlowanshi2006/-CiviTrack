import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CircleCheck,
  CircleHelp,
  Lock,
  MapPin,
  ShieldAlert,
  Timer,
  Trash2,
  User,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { deleteOwnIssue } from "@/lib/actions/issues";
import { CATEGORY_ICONS, PRIORITY_META, STATUS_FLOW, STATUS_META } from "@/lib/constants";
import { getComplaintFeedback, getIssueDetail, getSlaRules } from "@/lib/queries";
import { buildSlaRulesMap, computeIssueSla, SLA_STATUS_META } from "@/lib/sla";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { Alert } from "@/components/ui/field";
import { IssuesMap } from "@/components/map/issues-map";
import { CitizenFeedbackCard } from "@/components/issues/citizen-feedback-card";
import { CommentsSection, CopyLinkButton, UpvoteButton } from "@/components/issues/issue-engagement";
import { StatusHistoryTimeline } from "@/components/issues/status-history-timeline";
import { PageTransition } from "@/components/ui/motion";

export const metadata: Metadata = {
  title: "Complaint dossier",
};

async function IssueDossier({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ submitted?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [detail, session] = await Promise.all([
    getIssueDetail(id),
    getSessionUser(),
  ]);

  if (detail.access === "unauthenticated") {
    redirect(`/login?next=${encodeURIComponent(`/issues/${id}`)}`);
  }

  if (detail.access === "forbidden") {
    return (
      <div className="glass-civic mx-auto max-w-xl rounded-3xl p-8 text-center sm:p-10">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#FFF1F3] text-[#B4233C] ring-1 ring-[#B4233C]/28">
          <Lock className="size-7" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold text-[#30151B]">Access denied</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#765B62]">
          This complaint dossier is private. Only the reporting citizen, the assigned municipal field officer, or an authorized BMC administrator can view its details.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/me"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#B4233C] to-[#E85D75] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
          >
            Go to My Reports
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-white/75 px-4 py-2.5 text-sm font-semibold text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] transition hover:bg-[#FFF1F3]"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  if (!detail.issue) notFound();
  const { issue, hasRestrictedPhoto, reporterName, history, comments, hasUpvoted, isDemo } = detail;

  const isOwner = Boolean(session && session.id === issue.reporter_id);
  const isAdmin = session?.profile?.role === "admin";
  const showFeedbackSection = issue.status === "resolved" && (isOwner || isAdmin);
  const [slaRulesData, feedbackData] = await Promise.all([
    getSlaRules(),
    showFeedbackSection
      ? getComplaintFeedback(issue.id)
      : Promise.resolve({ feedback: null, migrationPending: false }),
  ]);

  const sla = computeIssueSla(issue, buildSlaRulesMap(slaRulesData.rules));
  const slaMeta = SLA_STATUS_META[sla.status];

  const CatIcon = CATEGORY_ICONS[issue.category?.slug ?? "other"] ?? CircleHelp;
  const priority = PRIORITY_META[issue.priority];
  const canDelete = Boolean(isOwner && issue.status === "reported");
  const currentStepIdx = STATUS_FLOW.indexOf(issue.status);

  return (
    <div className="space-y-6">
      {sp.submitted === "1" && (
        <Alert tone="success">
          <strong>Report registered ({ticketId(issue.id)}):</strong> Your civic complaint is now live on the Bhopal public ledger and routed to {issue.department?.name ?? "BMC Control Room"}.
        </Alert>
      )}

      {/* Header card */}
      <div className="glass-civic overflow-hidden rounded-3xl">
        <div className="tricolor h-1" />
        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-lg bg-[#FFF1F3] px-2.5 py-1 font-mono text-xs font-bold text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]">
                {ticketId(issue.id)}
              </span>
              <StatusBadge status={issue.status} pulse />
              <span className={cn("text-xs font-semibold", priority.className)}>{priority.label} priority</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <UpvoteButton
                issueId={issue.id}
                initialCount={issue.upvote_count}
                initialUpvoted={hasUpvoted}
                isSignedIn={Boolean(session)}
                isDemo={isDemo}
              />
              <CopyLinkButton />
            </div>
          </div>

          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#765B62]">
              <span
                className="grid size-6 place-items-center rounded-lg text-white"
                style={{ backgroundColor: issue.category?.color ?? "#12203a" }}
              >
                <CatIcon className="size-3.5" />
              </span>
              {issue.category?.name ?? "Civic Issue"}
            </div>
            <h1 className="font-display text-2xl font-bold text-[#30151B] sm:text-3xl">{issue.title}</h1>
            <p className="max-w-3xl whitespace-pre-line text-base leading-relaxed text-[#765B62]">{issue.description}</p>
          </div>

          {/* Step progress bar */}
          {issue.status !== "rejected" && (
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#FFF1F3] p-4 ring-1 ring-[rgba(180,35,60,0.16)] sm:grid-cols-4">
              {STATUS_FLOW.map((step, idx) => {
                const done = currentStepIdx >= idx;
                const current = issue.status === step;
                return (
                  <div key={step} className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                        done
                          ? current
                            ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white ring-4 ring-[#B4233C]/25"
                            : "bg-emerald-500 text-white"
                          : "bg-white/75 text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)]",
                      )}
                    >
                      {done && !current ? <Check className="size-3.5" /> : idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className={cn("truncate text-xs font-bold", done ? "text-[#30151B]" : "text-[#765B62]")}>
                        {STATUS_META[step].label}
                      </p>
                      <p className="truncate text-[11px] text-[#765B62]">{STATUS_META[step].description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Assignment Progress (Privacy-safe: shows department & assignment stage without exposing private officer info) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FFF1F3]/85 px-4 py-3 text-xs ring-1 ring-[rgba(180,35,60,0.16)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#30151B]">
                <Building2 className="size-3.5 text-[#B4233C]" />
                Department: <strong className="text-[#30151B]">{issue.department?.name ?? "BMC Central Control Desk"}</strong>
              </span>
              <span className="text-slate-600">·</span>
              {issue.assigned_officer_id ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-2.5 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-600/25">
                  <Check className="size-3" /> Field Officer Assigned
                  {issue.assigned_at ? ` (${formatDate(issue.assigned_at)})` : ""}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50/90 px-2.5 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-600/25">
                  Awaiting Field Officer Assignment
                </span>
              )}
            </div>
          </div>

          {/* SLA Deadline & Progress (Privacy-safe citizen view, Asia/Kolkata IST) */}
          <div className="space-y-3 rounded-2xl bg-[#FFF1F3]/85 p-4 ring-1 ring-[rgba(180,35,60,0.16)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#30151B]">
                  <Timer className="size-4 text-[#B4233C]" /> Service Level Agreement (SLA)
                </span>
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold", slaMeta.badge)}>
                  <span className={cn("size-1.5 rounded-full", slaMeta.dot)} />
                  {slaMeta.citizenLabel}
                </span>
                {sla.escalationLevel > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF1F3] px-2.5 py-0.5 text-[11px] font-bold text-[#B4233C] ring-1 ring-[#B4233C]/28">
                    <ShieldAlert className="size-3" /> Escalated to Senior Municipal Authority
                  </span>
                )}
              </div>
              <span className="text-xs font-semibold text-[#765B62]">
                Target deadline: <strong className="text-[#30151B]">{formatDate(sla.dueAt)}</strong>
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#FFF1F3]">
              <div
                className={cn("h-full rounded-full transition-all duration-500", slaMeta.bar)}
                style={{ width: `${sla.progressPercent}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#765B62]">
              <span>{sla.elapsedLabel}</span>
              <span className={cn("font-semibold", sla.isOverdue ? "text-[#B4233C]" : "text-[#30151B]")}>
                {sla.remainingLabel}
              </span>
            </div>
          </div>

          {issue.resolution_note && (
            <div className="flex items-start gap-3 rounded-2xl bg-emerald-50/90 p-4 text-sm text-emerald-700 ring-1 ring-inset ring-emerald-600/25">
              <CircleCheck className="mt-0.5 size-5 shrink-0 text-leaf-600" />
              <div>
                <p className="font-bold">Official resolution note</p>
                <p className="mt-0.5">{issue.resolution_note}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Content + sidebar */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {issue.photo_url ? (
            <div className="glass-civic overflow-hidden rounded-3xl p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={issue.photo_url}
                alt={issue.title}
                className="max-h-[28rem] w-full rounded-2xl object-cover"
              />
            </div>
          ) : hasRestrictedPhoto ? (
            <div className="glass-civic flex items-center gap-3.5 rounded-3xl p-5 text-sm text-[#765B62]">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[rgba(220,38,60,0.10)] text-[#B4233C] ring-1 ring-[#B4233C]/30">
                <Lock className="size-4" />
              </span>
              <div>
                <p className="font-semibold text-[#30151B]">Photo evidence on file (private storage)</p>
                <p className="text-xs text-[#765B62]">
                  For citizen privacy, attached photographs are visible only to the reporting citizen and authorized Bhopal Municipal Corporation administrators.
                </p>
              </div>
            </div>
          ) : null}

          {/* Citizen Feedback & Rating (shown only when complaint is Resolved, strictly for owner / admin) */}
          {showFeedbackSection && (
            <CitizenFeedbackCard
              complaintId={issue.id}
              initialFeedback={feedbackData.feedback}
              canSubmit={isOwner}
              migrationPending={feedbackData.migrationPending}
            />
          )}

          {/* Complete Status History Timeline */}
          <StatusHistoryTimeline history={history} currentStatus={issue.status} />

          <CommentsSection
            issueId={issue.id}
            comments={comments}
            isSignedIn={Boolean(session)}
            isDemo={isDemo}
          />
        </div>

        {/* Right rail: mini map + metadata */}
        <aside className="space-y-6">
          <div className="glass-civic overflow-hidden rounded-3xl">
            <div className="h-64 w-full">
              <IssuesMap issues={[issue]} selectedId={issue.id} center={[issue.lat, issue.lng]} zoom={15} />
            </div>
            <div className="space-y-3 p-5 text-sm">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-[#B4233C]" />
                <div>
                  <p className="font-semibold text-[#30151B]">{issue.ward || "Bhopal"}</p>
                  <p className="text-xs text-[#765B62]">{issue.address || "Pinned street coordinates"}</p>
                  <p className="mt-1 font-mono text-xs text-[#765B62]">
                    {issue.lat.toFixed(5)}, {issue.lng.toFixed(5)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="glass-civic space-y-3 rounded-3xl p-6 text-sm">
            <h3 className="font-display text-base font-bold text-[#30151B]">Docket metadata</h3>
            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#765B62]">
                  <Building2 className="size-3.5 text-[#B4233C]" /> Assigned department
                </dt>
                <dd className="font-semibold text-[#30151B]">{issue.department?.name ?? "BMC General"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#765B62]">
                  <User className="size-3.5 text-[#B4233C]" /> Reported by
                </dt>
                <dd className="font-semibold text-[#30151B]">{reporterName}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#765B62]">
                  <Calendar className="size-3.5 text-[#B4233C]" /> Filed on
                </dt>
                <dd className="font-semibold text-[#30151B]">{formatDate(issue.created_at)}</dd>
              </div>
              {issue.resolved_at && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1.5 text-emerald-700">
                    <CircleCheck className="size-3.5" /> Resolved on
                  </dt>
                  <dd className="font-semibold text-emerald-700">{formatDate(issue.resolved_at)}</dd>
                </div>
              )}
            </dl>

            {canDelete && (
              <form
                action={async () => {
                  "use server";
                  await deleteOwnIssue(issue.id);
                }}
                className="border-t border-[rgba(180,35,60,0.16)] pt-4"
              >
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 transition hover:bg-rose-100"
                >
                  <Trash2 className="size-3.5" /> Withdraw report (while still new)
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function IssueDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ submitted?: string }>;
}) {
  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5">
        <Link
          href="/issues"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#765B62] transition hover:text-[#30151B]"
        >
          <ArrowLeft className="size-4" /> Back to all issues
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="space-y-6">
            <div className="skeleton h-64 rounded-3xl" />
            <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
              <div className="skeleton h-96 rounded-3xl" />
              <div className="skeleton h-80 rounded-3xl" />
            </div>
          </div>
        }
      >
        <IssueDossier params={params} searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}
