"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  Clock,
  Inbox,
  MessageSquareText,
  Plus,
} from "lucide-react";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/actions/notifications";
import { STATUS_META } from "@/lib/constants";
import type { CitizenNotification } from "@/lib/types";
import { cn, formatDate, ticketId } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/field";
import {
  addLocalReadNotificationIds,
  useLocalReadNotificationIds,
} from "./use-local-read-notifications";

export function NotificationsCenterClient({
  initialNotifications,
  usesDedicatedTable,
}: {
  initialNotifications: CitizenNotification[];
  usesDedicatedTable: boolean;
}) {
  const router = useRouter();
  const [optimisticItems, setOptimisticItems] = useState<CitizenNotification[]>(initialNotifications);
  const [prevInitial, setPrevInitial] = useState<CitizenNotification[]>(initialNotifications);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [isPending, startTransition] = useTransition();

  if (initialNotifications !== prevInitial) {
    setPrevInitial(initialNotifications);
    setOptimisticItems(initialNotifications);
  }

  const localReadIds = useLocalReadNotificationIds(!usesDedicatedTable);
  const items = useMemo(
    () =>
      usesDedicatedTable || localReadIds.size === 0
        ? optimisticItems
        : optimisticItems.map((n) => (localReadIds.has(n.id) ? { ...n, is_read: true } : n)),
    [optimisticItems, usesDedicatedTable, localReadIds]
  );

  const unreadCount = items.filter((n) => !n.is_read).length;
  const visible = filter === "unread" ? items.filter((n) => !n.is_read) : items;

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

  const openComplaint = (notif: CitizenNotification) => {
    if (!notif.is_read) handleMarkOne(notif.id);
    router.push(`/issues/${notif.issue_id}`);
  };

  return (
    <div className="space-y-6">
      {!usesDedicatedTable && (
        <Alert tone="info">
          <strong>Status-history sync mode:</strong> Showing live status updates from your complaints. Run{" "}
          <code className="break-all rounded bg-white/80 px-1.5 py-0.5 font-mono text-xs">
            supabase/migrations/0003_notifications.sql
          </code>{" "}
          in your Supabase SQL Editor to persist read/unread status across devices in the dedicated{" "}
          <code className="break-all font-mono text-xs">public.notifications</code> table.
        </Alert>
      )}

      {/* Top Hero Header */}
      <div className="glass-dark relative overflow-hidden rounded-3xl p-6 text-[#30151B] sm:p-8">
        <div className="bg-grid-dark pointer-events-none absolute inset-0 opacity-65" />
        <div className="pointer-events-none absolute -top-24 right-12 size-64 rounded-full bg-electric-500/25 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-electric-500 to-cyber-500 text-white shadow-lg">
              <Bell className="size-6" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Citizen Notifications</h1>
                <span className="rounded-full bg-[rgba(220,38,60,0.07)] px-2.5 py-0.5 font-mono text-xs font-bold text-[#B4233C]">
                  {unreadCount} unread
                </span>
              </div>
              <p className="mt-0.5 text-sm text-[#765B62]">
                Real-time alerts whenever Bhopal Municipal Corporation updates one of your complaints.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {unreadCount > 0 && (
              <Button type="button" variant="light" size="md" disabled={isPending} onClick={handleMarkAll}>
                <CheckCheck className="size-4" /> Mark all as read
              </Button>
            )}
            <ButtonLink href="/me" variant="accent" size="md">
              My Reports
            </ButtonLink>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl bg-white/75 p-1 ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={cn(
              "rounded-xl px-4 py-2 text-xs font-bold transition",
              filter === "all"
                ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-sm"
                : "text-[#765B62] hover:text-[#B4233C]",
            )}
          >
            All ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("unread")}
            className={cn(
              "rounded-xl px-4 py-2 text-xs font-bold transition",
              filter === "unread"
                ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-sm"
                : "text-[#765B62] hover:text-[#B4233C]",
            )}
          >
            Unread ({unreadCount})
          </button>
        </div>
      </div>

      {/* List */}
      {visible.length === 0 ? (
        <div className="glass-civic flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-[rgba(220,38,60,0.10)] text-[#B4233C] ring-1 ring-[#B4233C]/30">
            <Inbox className="size-7" />
          </span>
          <h2 className="mt-4 font-display text-xl font-bold text-[#30151B]">
            {filter === "unread" ? "No unread notifications" : "No notifications yet"}
          </h2>
          <p className="mt-1 max-w-md text-sm text-[#765B62]">
            {filter === "unread"
              ? "You've reviewed all recent complaint status updates."
              : "When municipal officials acknowledge, start work on, or resolve your complaints, updates will appear here."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {filter === "unread" && (
              <Button type="button" variant="secondary" size="md" onClick={() => setFilter("all")}>
                Show all notifications
              </Button>
            )}
            <ButtonLink href="/issues/new" variant="accent" size="md">
              <Plus className="size-4" /> Report an issue
            </ButtonLink>
          </div>
        </div>
      ) : (
        <ul className="space-y-3.5">
          {visible.map((notif) => {
            const newMeta = STATUS_META[notif.new_status];
            const oldMeta = notif.old_status ? STATUS_META[notif.old_status] : null;
            return (
              <li
                key={notif.id}
                className={cn(
                  "glass-civic glass-civic-hover rounded-3xl p-5 sm:p-6",
                  !notif.is_read && "ring-2 ring-[#B4233C]/45",
                )}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {!notif.is_read && (
                        <span className="size-2.5 rounded-full bg-cyber-400 ring-4 ring-cyber-400/20" />
                      )}
                      <span className="rounded-lg bg-[#FFF1F3] px-2.5 py-0.5 font-mono text-xs font-bold text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]">
                        {ticketId(notif.issue_id)}
                      </span>
                      {notif.notification_type === "sla_escalation" && (
                        <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          SLA Escalated
                        </span>
                      )}
                      {notif.notification_type === "sla_overdue" && (
                        <span className="rounded-full bg-orange-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          SLA Overdue
                        </span>
                      )}
                      {oldMeta && notif.notification_type !== "sla_escalation" && notif.notification_type !== "sla_overdue" && (
                        <>
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset opacity-80",
                              oldMeta.badge,
                            )}
                          >
                            {oldMeta.label}
                          </span>
                          <ArrowRight className="size-3.5 text-[#765B62]" />
                        </>
                      )}
                      <StatusBadge status={notif.new_status} pulse={!notif.is_read} />
                    </div>

                    <button
                      type="button"
                      onClick={() => openComplaint(notif)}
                      className="block text-left font-display text-lg font-bold text-[#30151B] transition hover:text-[#B4233C]"
                    >
                      {notif.issue_title}
                    </button>

                    {notif.note && (
                      <div className="flex items-start gap-2 rounded-2xl bg-white/90 px-3.5 py-2.5 text-sm text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)]">
                        <MessageSquareText className="mt-0.5 size-4 shrink-0 text-electric-600" />
                        <div className="min-w-0">
                          <span className="block text-[10.5px] font-bold tracking-wider text-[#765B62] uppercase">
                            Official Remark / Reason
                          </span>
                          <p className="mt-0.5 break-words">{notif.note}</p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-500">
                      <time dateTime={notif.created_at} className="inline-flex items-center gap-1 font-mono">
                        <Clock className="size-3.5 text-[#765B62]" /> {formatDate(notif.created_at, true)}
                      </time>
                      <span>· {newMeta.description}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                    <Link
                      href={`/issues/${notif.issue_id}`}
                      onClick={() => {
                        if (!notif.is_read) handleMarkOne(notif.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#B4233C] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#7F1D2D]"
                    >
                      View complaint <ArrowRight className="size-3.5" />
                    </Link>

                    {!notif.is_read ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleMarkOne(notif.id)}
                        className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-electric-600 ring-1 ring-electric-200 transition hover:bg-electric-50"
                      >
                        <Check className="size-3.5" /> Mark as read
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#765B62]">
                        <CheckCheck className="size-3.5" /> Read
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
