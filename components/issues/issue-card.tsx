import Link from "next/link";
import { ArrowUpRight, Building2, Camera, CircleHelp, MapPin, MessageSquare, ThumbsUp } from "lucide-react";
import { CATEGORY_ICONS, PRIORITY_META } from "@/lib/constants";
import type { IssueWithRelations } from "@/lib/types";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { TiltCard } from "@/components/ui/motion";

export function IssueCard({
  issue,
  compact,
  showPhoto = false,
}: {
  issue: IssueWithRelations;
  compact?: boolean;
  showPhoto?: boolean;
}) {
  const Icon = CATEGORY_ICONS[issue.category?.slug ?? "other"] ?? CircleHelp;
  const priority = PRIORITY_META[issue.priority];
  const hasRenderablePhoto = Boolean(showPhoto && issue.photo_url && /^https?:\/\//i.test(issue.photo_url));

  return (
    <TiltCard intensity={5} className="h-full rounded-3xl">
      <Link
        href={`/issues/${issue.id}`}
        className={cn(
          "glass-civic glass-civic-hover group relative flex h-full flex-col justify-between overflow-hidden rounded-3xl p-5",
          compact && "p-4",
        )}
      >
        {/* Top subtle accent shimmer line */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyber-400/70 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        />

        <div className="space-y-3.5">
          {hasRenderablePhoto && (
            <div className="relative -mx-1 -mt-1 overflow-hidden rounded-2xl bg-[#FFF7F7] ring-1 ring-[rgba(180,35,60,0.16)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={issue.photo_url!}
                alt={issue.title}
                loading="lazy"
                className="h-44 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-white/92 px-2.5 py-1 text-[10.5px] font-semibold text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur">
                <Camera className="size-3 text-[#B4233C]" /> Evidence attached
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-sm ring-1 ring-[rgba(180,35,60,0.16)] transition-transform duration-300 group-hover:scale-105"
                style={{ backgroundColor: issue.category?.color ?? "#B4233C" }}
              >
                <Icon className="size-4" />
              </span>
              <div>
                <p className="font-mono text-[11px] font-bold text-[#B4233C]">{ticketId(issue.id)}</p>
                <p className="text-xs font-semibold text-[#765B62]">{issue.category?.name ?? "Civic Issue"}</p>
              </div>
            </div>
            <StatusBadge status={issue.status} pulse />
          </div>

          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-lg leading-snug font-bold text-[#30151B] transition-colors group-hover:text-[#B4233C]">
                {issue.title}
              </h3>
              <ArrowUpRight className="mt-1 size-4 shrink-0 text-[#765B62] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#B4233C]" />
            </div>
            {!compact && (
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#765B62]">{issue.description}</p>
            )}
          </div>
        </div>

        <div className="mt-4 space-y-2.5 border-t border-[rgba(180,35,60,0.16)] pt-3.5 text-xs text-[#765B62]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-semibold text-[#30151B]">
              <MapPin className="size-3.5 shrink-0 text-[#B4233C]" />
              <span className="truncate">{issue.ward || issue.address || "Bhopal"}</span>
            </span>
            {issue.department && (
              <span className="inline-flex items-center gap-1 truncate rounded-md bg-[#FFF1F3] px-2 py-0.5 text-[11px] font-medium text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)]">
                <Building2 className="size-3 shrink-0 text-[#B4233C]" /> {issue.department.name}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 font-semibold text-[#30151B]">
                <ThumbsUp className="size-3.5 text-[#B4233C]" /> {issue.upvote_count}
              </span>
              <span className="inline-flex items-center gap-1 text-[#765B62]">
                <MessageSquare className="size-3.5 text-[#765B62]" /> {issue.comment_count}
              </span>
              <span className={cn("font-semibold", priority.className)}>{priority.label}</span>
            </div>
            <time dateTime={issue.created_at} className="shrink-0 font-mono text-[11px] text-[#765B62]">
              {formatDate(issue.created_at)}
            </time>
          </div>
        </div>
      </Link>
    </TiltCard>
  );
}
