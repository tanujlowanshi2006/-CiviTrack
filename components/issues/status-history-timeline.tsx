import { ArrowRight, Clock, History, MessageSquareText, ShieldCheck, User } from "lucide-react";
import { STATUS_META } from "@/lib/constants";
import type { IssueStatus, StatusHistoryEntry } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";

/** Formats elapsed time between two ISO timestamps, e.g. "+6h 15m" or "+2d 4h" */
function elapsedLabel(prevIso: string, currIso: string): string | null {
  const diffMs = +new Date(currIso) - +new Date(prevIso);
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return null;
  const totalMins = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return hours > 0 ? `+${days}d ${hours}h` : `+${days}d`;
  if (hours > 0) return mins > 0 ? `+${hours}h ${mins}m` : `+${hours}h`;
  return `+${mins}m`;
}

export function StatusHistoryTimeline({
  history,
  currentStatus,
  compact = false,
  className,
}: {
  history: StatusHistoryEntry[];
  currentStatus: IssueStatus;
  compact?: boolean;
  className?: string;
}) {
  // Ensure strict chronological order (oldest -> newest)
  const ordered = [...history].sort((a, b) => +new Date(a.changed_at) - +new Date(b.changed_at));

  return (
    <section
      aria-label="Complaint status history timeline"
      className={cn(
        compact
          ? "glass-civic-subtle rounded-2xl p-5"
          : "glass-civic rounded-3xl p-6 sm:p-8",
        className,
      )}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(180,35,60,0.16)] pb-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#B4233C] to-[#E85D75] text-white shadow-sm">
            <History className="size-4" />
          </span>
          <div>
            <h2 className={cn("font-display font-bold text-[#30151B]", compact ? "text-base" : "text-xl")}>
              Status History Timeline
            </h2>
            <p className="text-xs text-[#765B62]">
              Chronological audit log · {ordered.length} {ordered.length === 1 ? "event" : "events"} recorded
            </p>
          </div>
        </div>
        <StatusBadge status={currentStatus} pulse />
      </div>

      {ordered.length === 0 ? (
        <div className="mt-5 rounded-2xl bg-[#FFF7F7] p-5 text-center text-sm text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)]">
          No status updates have been recorded for this complaint yet.
        </div>
      ) : (
        <ol className={cn("relative mt-6 space-y-5", compact ? "pl-7" : "pl-8 sm:pl-9")}>
          {/* Vertical gradient rail */}
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute top-3 bottom-3 w-[2px] rounded-full bg-gradient-to-b from-cyber-400 via-electric-500 to-leaf-500/80",
              compact ? "left-[11px]" : "left-[13px]",
            )}
          />

          {ordered.map((entry, idx) => {
            const newMeta = STATUS_META[entry.new_status];
            const oldMeta = entry.old_status ? STATUS_META[entry.old_status] : null;
            const StepIcon = newMeta.icon;
            const isLatest = idx === ordered.length - 1;
            const isInitial = entry.old_status === null;
            const delta = idx > 0 ? elapsedLabel(ordered[idx - 1].changed_at, entry.changed_at) : null;
            const isAdminActor =
              entry.actor?.role === "admin" ||
              entry.actor?.role === "officer" ||
              (!isInitial && entry.actor === null);
            const actorLabel =
              entry.actor?.full_name ||
              (isInitial ? "Reporting Citizen" : "BMC Municipal Official");

            return (
              <li key={entry.id} className="relative">
                {/* Timeline milestone node */}
                <span
                  aria-hidden
                  style={{ backgroundColor: newMeta.hex }}
                  className={cn(
                    "absolute top-1 grid place-items-center rounded-full text-white shadow-sm ring-4 ring-[#FFF7F7]",
                    compact ? "-left-7 size-6" : "-left-8 size-7 sm:-left-9",
                    isLatest && "ring-[#B4233C]/30",
                  )}
                >
                  {isLatest && entry.new_status !== "resolved" && entry.new_status !== "rejected" && (
                    <span
                      style={{ backgroundColor: newMeta.hex }}
                      className="absolute inset-0 animate-ping-slow rounded-full opacity-55"
                    />
                  )}
                  <StepIcon className={cn("relative", compact ? "size-3" : "size-3.5")} />
                </span>

                {/* Event Card */}
                <div
                  className={cn(
                    "rounded-2xl border p-4 transition-all duration-200",
                    isLatest
                      ? "border-[#B4233C]/40 bg-gradient-to-br from-[#FFF7F7]/90 via-[#FFF7F7]/80 to-[#B4233C] shadow-lg"
                      : "border-[rgba(180,35,60,0.16)] bg-[#FFF1F3]/85 hover:border-[rgba(180,35,60,0.16)]",
                  )}
                >
                  {/* Top row: transition badges + timestamp */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {oldMeta ? (
                        <>
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset opacity-85",
                              oldMeta.badge,
                            )}
                          >
                            {oldMeta.label}
                          </span>
                          <ArrowRight className="size-3.5 shrink-0 text-[#765B62]" aria-label="changed to" />
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset",
                              newMeta.badge,
                            )}
                          >
                            {newMeta.label}
                          </span>
                        </>
                      ) : (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset",
                            newMeta.badge,
                          )}
                        >
                          {newMeta.label} · Initial Filing
                        </span>
                      )}

                      {isLatest && (
                        <span className="rounded-full bg-[#B4233C] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#B4233C] uppercase">
                          Current
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#765B62]">
                      {delta && (
                        <span className="rounded-md bg-[#FFF7F7] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]">
                          {delta}
                        </span>
                      )}
                      <time
                        dateTime={entry.changed_at}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#765B62]"
                      >
                        <Clock className="size-3 shrink-0 text-[#765B62]" />
                        {formatDate(entry.changed_at, true)}
                      </time>
                    </div>
                  </div>

                  {/* Admin remark / reason block */}
                  {entry.note && (
                    <div
                      className={cn(
                        "mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm leading-relaxed",
                        isAdminActor
                          ? "bg-[rgba(220,38,60,0.10)] text-[#30151B] ring-1 ring-inset ring-[#B4233C]/25"
                          : "bg-[#FFF1F3] text-[#765B62] ring-1 ring-inset ring-[rgba(180,35,60,0.16)]",
                      )}
                    >
                      <MessageSquareText
                        className={cn(
                          "mt-0.5 size-4 shrink-0",
                          isAdminActor ? "text-[#B4233C]" : "text-[#765B62]",
                        )}
                      />
                      <div className="min-w-0">
                        <span className="block text-[10.5px] font-bold tracking-wider text-[#765B62] uppercase">
                          {isInitial ? "Filing Summary" : "Official Remark / Reason"}
                        </span>
                        <p className="mt-0.5 break-words">{entry.note}</p>
                      </div>
                    </div>
                  )}

                  {/* Actor attribution footer */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#765B62]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink-600">
                      {isAdminActor ? (
                        <>
                          <ShieldCheck className="size-3.5 text-electric-600" />
                          <span>{actorLabel}</span>
                          <span className="rounded bg-[#B4233C] px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-white uppercase">
                            BMC Admin
                          </span>
                        </>
                      ) : (
                        <>
                          <User className="size-3.5 text-[#765B62]" />
                          <span>{actorLabel}</span>
                        </>
                      )}
                    </span>
                    <span className="text-[11px] text-[#765B62]">{newMeta.description}</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
