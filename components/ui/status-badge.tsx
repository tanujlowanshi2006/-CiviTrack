import { STATUS_META } from "@/lib/constants";
import type { IssueStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className, pulse }: { status: IssueStatus; className?: string; pulse?: boolean }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tracking-wide ring-1 ring-inset backdrop-blur-sm",
        meta.badge,
        className,
      )}
    >
      <span className="relative flex size-1.5">
        {pulse && status !== "resolved" && status !== "rejected" && (
          <span className={cn("absolute inline-flex size-full animate-ping-slow rounded-full", meta.dot)} />
        )}
        <span className={cn("relative inline-flex size-1.5 rounded-full", meta.dot)} />
      </span>
      {meta.label}
    </span>
  );
}
