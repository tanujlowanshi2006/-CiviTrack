"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowRight, Bell, Check, CheckCheck, Clock, Inbox, MessageSquareText } from "lucide-react";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/actions/notifications";
import { STATUS_META } from "@/lib/constants";
import type { CitizenNotification } from "@/lib/types";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  addLocalReadNotificationIds,
  useLocalReadNotificationIds,
} from "./use-local-read-notifications";

export function NotificationBell({
  initialNotifications,
  usesDedicatedTable,
}: {
  initialNotifications: CitizenNotification[];
  usesDedicatedTable: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [optimisticItems, setOptimisticItems] = useState<CitizenNotification[]>(initialNotifications);
  const [prevInitial, setPrevInitial] = useState<CitizenNotification[]>(initialNotifications);
  const [isPending, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  if (initialNotifications !== prevInitial) {
    setPrevInitial(initialNotifications);
    setOptimisticItems(initialNotifications);
  }

  // When running in fallback mode (before 0003_notifications.sql is applied), overlay local read IDs
  const localReadIds = useLocalReadNotificationIds(!usesDedicatedTable);
  const items = useMemo(
    () =>
      usesDedicatedTable || localReadIds.size === 0
        ? optimisticItems
        : optimisticItems.map((n) => (localReadIds.has(n.id) ? { ...n, is_read: true } : n)),
    [optimisticItems, usesDedicatedTable, localReadIds]
  );

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const unreadCount = items.filter((n) => !n.is_read).length;

  const handleMarkOne = (id: string) => {
    setOptimisticItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    if (!usesDedicatedTable) {
      addLocalReadNotificationIds([id]);
    }
    startTransition(async () => {
      await markNotificationRead(id);
    });
  };

  const handleMarkAll = () => {
    if (unreadCount === 0) return;
    setOptimisticItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    if (!usesDedicatedTable) {
      addLocalReadNotificationIds(items.map((n) => n.id));
    }
    startTransition(async () => {
      await markAllNotificationsRead();
    });
  };

  const handleOpenIssue = (notif: CitizenNotification) => {
    if (!notif.is_read) {
      handleMarkOne(notif.id);
    }
    setOpen(false);
    router.push(`/issues/${notif.issue_id}`);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "relative grid size-10 place-items-center rounded-xl transition sm:size-10",
          open
            ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-[0_4px_16px_-4px_rgb(6_182_212/0.55)] ring-1 ring-[rgba(180,35,60,0.16)]"
            : "bg-white/75 text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] hover:bg-[#FFF1F3] hover:ring-cyber-400/40",
        )}
      >
        <Bell className="size-[18px]" />
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} unread`}
            className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-[#B4233C] to-[#E85D75] px-1 font-mono text-[10px] font-bold text-white shadow-sm ring-2 ring-[#FFF7F7]"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Citizen notifications"
          className="glass-civic fixed inset-x-3 top-[4.5rem] z-[1200] animate-scale-in overflow-hidden rounded-3xl sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2.5 sm:w-[25rem]"
        >
          <div className="tricolor h-[3px]" />

          {/* Dropdown Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[rgba(180,35,60,0.16)] bg-[#FFF1F3] px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold text-[#30151B]">Notifications</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[rgba(220,38,60,0.10)] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#B4233C] ring-1 ring-[#B4233C]/30">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={isPending}
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#B4233C] transition hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B] disabled:opacity-50"
              >
                <CheckCheck className="size-3.5" /> Mark all read
              </button>
            )}
          </div>

          {/* Notification List */}
          <div className="max-h-[min(26rem,65vh)] divide-y divide-[rgba(180,35,60,0.16)] overflow-y-auto">
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <span className="grid size-11 place-items-center rounded-2xl bg-[rgba(220,38,60,0.10)] text-[#B4233C] ring-1 ring-[#B4233C]/25">
                  <Inbox className="size-5" />
                </span>
                <p className="mt-3 text-sm font-bold text-[#30151B]">All caught up</p>
                <p className="mt-1 text-xs text-[#765B62]">
                  You&apos;ll be notified here whenever a municipal official updates one of your complaints.
                </p>
              </div>
            ) : (
              items.slice(0, 8).map((notif) => {
                const newMeta = STATUS_META[notif.new_status];
                const oldMeta = notif.old_status ? STATUS_META[notif.old_status] : null;
                return (
                  <div
                    key={notif.id}
                    className={cn(
                      "group relative px-4 py-3.5 transition",
                      notif.is_read ? "bg-transparent hover:bg-[rgba(220,38,60,0.07)]" : "bg-[rgba(220,38,60,0.10)] hover:bg-[rgba(220,38,60,0.10)]",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          notif.is_read ? "bg-slate-600" : "bg-cyber-400 ring-4 ring-cyber-400/20",
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleOpenIssue(notif)}
                          className="w-full text-left"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-[#B4233C]">
                              {ticketId(notif.issue_id)}
                            </span>
                            <div className="flex items-center gap-1">
                              {notif.notification_type === "sla_escalation" && (
                                <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  SLA Escalated
                                </span>
                              )}
                              {notif.notification_type === "sla_overdue" && (
                                <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-bold text-white">
                                  SLA Overdue
                                </span>
                              )}
                              <StatusBadge status={notif.new_status} className="px-2 py-0.5 text-[10.5px]" />
                            </div>
                          </div>

                          <p className="mt-1 line-clamp-1 text-sm font-bold text-[#30151B] group-hover:text-[#B4233C]">
                            {notif.issue_title}
                          </p>

                          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-[#765B62]">
                            {oldMeta ? (
                              <>
                                <span>Status changed from</span>
                                <strong className="font-semibold text-[#30151B]">{oldMeta.label}</strong>
                                <ArrowRight className="size-3 text-[#765B62]" />
                                <strong className="font-semibold text-[#30151B]">{newMeta.label}</strong>
                              </>
                            ) : (
                              <span>
                                Status updated to <strong className="font-semibold text-[#30151B]">{newMeta.label}</strong>
                              </span>
                            )}
                          </p>

                          {notif.note && (
                            <p className="mt-1.5 line-clamp-2 flex items-start gap-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 text-xs text-ink-600 ring-1 ring-inset ring-ink-200/70">
                              <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-electric-500" />
                              <span>{notif.note}</span>
                            </p>
                          )}
                        </button>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <time
                            dateTime={notif.created_at}
                            className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#765B62]"
                          >
                            <Clock className="size-3" /> {formatDate(notif.created_at, true)}
                          </time>
                          {!notif.is_read && (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleMarkOne(notif.id)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-[#B4233C] hover:bg-[rgba(220,38,60,0.07)]"
                            >
                              <Check className="size-3" /> Mark read
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-[rgba(180,35,60,0.16)] bg-white/90 px-4 py-2.5 text-center">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#30151B] transition hover:text-[#B4233C]"
            >
              Open Notification Center <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
