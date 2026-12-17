import {
  CircleCheck,
  CircleDot,
  CircleHelp,
  CircleX,
  Construction,
  Droplets,
  Eye,
  Lightbulb,
  type LucideIcon,
  TrafficCone,
  Trash2,
  Trees,
  Wrench,
  Waves,
} from "lucide-react";
import type { Category, IssuePriority, IssueStatus, WardPriorityLevel } from "./types";

/* ---------------- Map ---------------- */
export const BHOPAL_CENTER: [number, number] = [
  Number(process.env.NEXT_PUBLIC_MAP_CENTER_LAT ?? 23.2599),
  Number(process.env.NEXT_PUBLIC_MAP_CENTER_LNG ?? 77.4126),
];
export const DEFAULT_ZOOM = Number(process.env.NEXT_PUBLIC_MAP_ZOOM ?? 12);

/** Rough bounding box of Bhopal municipal area (used for validation + map bounds) */
export const BHOPAL_BOUNDS = {
  south: 23.05,
  north: 23.45,
  west: 77.15,
  east: 77.65,
} as const;

export function isInBhopal(lat: number, lng: number) {
  return (
    lat >= BHOPAL_BOUNDS.south &&
    lat <= BHOPAL_BOUNDS.north &&
    lng >= BHOPAL_BOUNDS.west &&
    lng <= BHOPAL_BOUNDS.east
  );
}

export const POPULAR_LOCALITIES: { name: string; lat: number; lng: number }[] = [
  { name: "MP Nagar", lat: 23.2332, lng: 77.4343 },
  { name: "Arera Colony", lat: 23.212, lng: 77.43 },
  { name: "New Market", lat: 23.2335, lng: 77.4005 },
  { name: "Kolar Road", lat: 23.178, lng: 77.415 },
  { name: "BHEL", lat: 23.249, lng: 77.47 },
  { name: "Old City", lat: 23.262, lng: 77.4 },
  { name: "Bairagarh", lat: 23.27, lng: 77.34 },
  { name: "Shahpura", lat: 23.195, lng: 77.425 },
  { name: "Lalghati", lat: 23.278, lng: 77.378 },
  { name: "Hoshangabad Rd", lat: 23.175, lng: 77.47 },
];

/* ---------------- Status ---------------- */
export const STATUS_FLOW: IssueStatus[] = ["reported", "acknowledged", "in_progress", "resolved"];

export const STATUS_META: Record<
  IssueStatus,
  { label: string; description: string; icon: LucideIcon; badge: string; dot: string; hex: string }
> = {
  reported: {
    label: "Reported",
    description: "Received and awaiting review",
    icon: CircleDot,
    badge: "bg-sky-50/90 text-sky-800 ring-sky-600/20",
    dot: "bg-sky-600",
    hex: "#0284c7",
  },
  acknowledged: {
    label: "Acknowledged",
    description: "Verified and assigned to a department",
    icon: Eye,
    badge: "bg-violet-50/90 text-violet-800 ring-violet-600/20",
    dot: "bg-violet-600",
    hex: "#7c3aed",
  },
  in_progress: {
    label: "In progress",
    description: "Field team is working on it",
    icon: Wrench,
    badge: "bg-amber-50/90 text-amber-900 ring-amber-600/25",
    dot: "bg-amber-600",
    hex: "#d97706",
  },
  resolved: {
    label: "Resolved",
    description: "Work completed and verified",
    icon: CircleCheck,
    badge: "bg-emerald-50/90 text-emerald-800 ring-emerald-600/22",
    dot: "bg-emerald-600",
    hex: "#059669",
  },
  rejected: {
    label: "Rejected",
    description: "Closed without action",
    icon: CircleX,
    badge: "bg-[#FFF1F3] text-[#7F1D2D] ring-[#B4233C]/25",
    dot: "bg-[#B4233C]",
    hex: "#B4233C",
  },
};

export const PRIORITY_META: Record<IssuePriority, { label: string; className: string }> = {
  low: { label: "Low", className: "text-[#765B62]" },
  medium: { label: "Medium", className: "text-sky-700" },
  high: { label: "High", className: "text-amber-700" },
  critical: { label: "Critical", className: "text-[#B4233C]" },
};

/**
 * Ward Priority System based strictly on pending (`reported + acknowledged`) count.
 * Resolved and rejected complaints never increase pending priority.
 */
export function getWardPriority(pendingCount: number): WardPriorityLevel {
  if (pendingCount >= 10) return "critical";
  if (pendingCount >= 5) return "high";
  if (pendingCount >= 2) return "medium";
  if (pendingCount === 1) return "normal";
  return "clear";
}

export const WARD_PRIORITY_META: Record<
  WardPriorityLevel,
  {
    label: string;
    threshold: string;
    badge: string;
    dot: string;
    hex: string;
    rank: number;
  }
> = {
  critical: {
    label: "Critical",
    threshold: "10+ pending",
    badge: "bg-[#FFF1F3] text-[#7F1D2D] ring-1 ring-[#B4233C]/28",
    dot: "bg-[#B4233C]",
    hex: "#B4233C",
    rank: 4,
  },
  high: {
    label: "High",
    threshold: "5–9 pending",
    badge: "bg-orange-50/90 text-orange-800 ring-1 ring-orange-600/25",
    dot: "bg-orange-600",
    hex: "#ea580c",
    rank: 3,
  },
  medium: {
    label: "Medium",
    threshold: "2–4 pending",
    badge: "bg-amber-50/90 text-amber-900 ring-1 ring-amber-600/25",
    dot: "bg-amber-600",
    hex: "#d97706",
    rank: 2,
  },
  normal: {
    label: "Normal",
    threshold: "1 pending",
    badge: "bg-sky-50/90 text-sky-800 ring-1 ring-sky-600/22",
    dot: "bg-sky-600",
    hex: "#0284c7",
    rank: 1,
  },
  clear: {
    label: "Clear",
    threshold: "0 pending",
    badge: "bg-emerald-50/90 text-emerald-800 ring-1 ring-emerald-600/22",
    dot: "bg-emerald-600",
    hex: "#059669",
    rank: 0,
  },
};

export function normalizeWardKey(raw: string | null | undefined): string {
  const cleaned = (raw ?? "").trim().replace(/\s+/g, " ");
  return cleaned ? cleaned.toLowerCase() : "__unspecified__";
}

export function normalizeWardDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw ?? "").trim().replace(/\s+/g, " ");
  return cleaned || "Unspecified Locality";
}

/* ---------------- Categories ---------------- */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  pothole: Construction,
  garbage: Trash2,
  streetlight: Lightbulb,
  water: Droplets,
  drainage: Waves,
  park: Trees,
  encroachment: TrafficCone,
  other: CircleHelp,
};

export const CATEGORY_HINTS: Record<string, string> = {
  pothole: "Potholes, broken roads, damaged speed breakers",
  garbage: "Uncollected waste, overflowing bins, dumping",
  streetlight: "Lights not working, damaged poles, exposed wires",
  water: "Pipeline leaks, no supply, dirty water",
  drainage: "Blocked drains, sewage overflow, waterlogging",
  park: "Fallen trees, park damage, broken benches",
  encroachment: "Footpath encroachment, illegal parking",
  other: "Anything else that needs civic attention",
};

/** Mirrors supabase/migrations/0002_lookup_data.sql, used when Supabase isn't connected yet. */
export const FALLBACK_CATEGORIES: Category[] = [
  { id: 1, name: "Pothole / Road Damage", slug: "pothole", icon: "construction", color: "#f97316", default_department_id: 1 },
  { id: 2, name: "Garbage / Waste", slug: "garbage", icon: "trash-2", color: "#84cc16", default_department_id: 2 },
  { id: 3, name: "Street Light", slug: "streetlight", icon: "lightbulb", color: "#eab308", default_department_id: 3 },
  { id: 4, name: "Water Leakage / Supply", slug: "water", icon: "droplets", color: "#0ea5e9", default_department_id: 4 },
  { id: 5, name: "Drainage / Sewage", slug: "drainage", icon: "waves", color: "#8b5cf6", default_department_id: 5 },
  { id: 6, name: "Fallen Tree / Park", slug: "park", icon: "trees", color: "#22c55e", default_department_id: 6 },
  { id: 7, name: "Encroachment / Traffic", slug: "encroachment", icon: "traffic-cone", color: "#ef4444", default_department_id: 7 },
  { id: 8, name: "Other", slug: "other", icon: "circle-help", color: "#64748b", default_department_id: null },
];

export const PHOTO_BUCKET = "issue-photos";
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
