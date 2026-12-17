"use client";

import { useMemo, useSyncExternalStore } from "react";

const FALLBACK_STORAGE_KEY = "civitrack_read_notifications_v1";
const SYNC_EVENT = "civitrack:read-notifications-changed";

function readRawSnapshot(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(FALLBACK_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === FALLBACK_STORAGE_KEY || e.key === null) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(SYNC_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(SYNC_EVENT, callback);
  };
}

function parseReadIds(raw: string): Set<string> {
  if (!raw) return new Set();
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === "string")) : new Set();
  } catch {
    return new Set();
  }
}

/**
 * Hydration-safe localStorage read-ID set used only in fallback mode
 * (before `supabase/migrations/0003_notifications.sql` has been applied).
 * Syncs automatically across NotificationBell and /notifications in the same tab.
 */
export function useLocalReadNotificationIds(enabled: boolean): Set<string> {
  const raw = useSyncExternalStore(
    subscribe,
    () => (enabled ? readRawSnapshot() : ""),
    () => ""
  );
  return useMemo(() => (enabled ? parseReadIds(raw) : new Set<string>()), [enabled, raw]);
}

export function addLocalReadNotificationIds(ids: string[]) {
  if (typeof window === "undefined" || ids.length === 0) return;
  try {
    const set = parseReadIds(readRawSnapshot());
    for (const id of ids) set.add(id);
    window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(Array.from(set).slice(-200)));
    window.dispatchEvent(new Event(SYNC_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
