"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { FormState } from "@/lib/types";

const slaRuleSchema = z
  .object({
    priority: z.enum(["critical", "high", "medium", "low"]),
    resolutionHours: z.coerce.number().int().min(1, "Must be at least 1 hour").max(720, "Max 720 hours (30 days)"),
    dueSoonThresholdHours: z.coerce.number().int().min(1, "Must be at least 1 hour").max(360),
    escalationIntervalHours: z.coerce.number().int().min(1, "Must be at least 1 hour").max(168, "Max 168 hours"),
    maxEscalationLevel: z.coerce.number().int().min(1, "Must be between 1 and 3").max(3, "Max 3 escalation levels (L1–L3)"),
    l1Authority: z.string().trim().min(2, "Required").max(120),
    l2Authority: z.string().trim().min(2, "Required").max(120),
    l3Authority: z.string().trim().min(2, "Required").max(120),
  })
  .refine((d) => d.dueSoonThresholdHours < d.resolutionHours, {
    path: ["dueSoonThresholdHours"],
    message: "Due-soon threshold must be smaller than resolution deadline hours.",
  });

/**
 * Updates an SLA rule in `public.sla_rules` (Admin only — enforced on server & DB RLS).
 */
export async function adminUpdateSlaRule(formData: FormData): Promise<FormState> {
  const parsed = slaRuleSchema.safeParse({
    priority: formData.get("priority"),
    resolutionHours: formData.get("resolutionHours"),
    dueSoonThresholdHours: formData.get("dueSoonThresholdHours"),
    escalationIntervalHours: formData.get("escalationIntervalHours"),
    maxEscalationLevel: formData.get("maxEscalationLevel"),
    l1Authority: formData.get("l1Authority") || "Department Head",
    l2Authority: formData.get("l2Authority") || "Zonal Commissioner",
    l3Authority: formData.get("l3Authority") || "Municipal Commissioner",
  });

  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    const firstMsg = Object.values(fieldErrors).flat()[0];
    return {
      ok: false,
      error: firstMsg ?? "Please review the SLA rule fields.",
      fieldErrors,
    };
  }

  if (!isSupabaseConfigured) {
    return { ok: false, error: "Connect Supabase in .env.local to update SLA rules." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in as an administrator." };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") {
    return { ok: false, error: "Access denied. Only municipal administrators can modify SLA rules." };
  }

  const { error } = await supabase
    .from("sla_rules")
    .update({
      resolution_hours: parsed.data.resolutionHours,
      due_soon_threshold_hours: parsed.data.dueSoonThresholdHours,
      escalation_interval_hours: parsed.data.escalationIntervalHours,
      max_escalation_level: parsed.data.maxEscalationLevel,
      l1_authority: parsed.data.l1Authority,
      l2_authority: parsed.data.l2Authority,
      l3_authority: parsed.data.l3Authority,
    })
    .eq("priority", parsed.data.priority);

  if (error) {
    if (error.message.includes("sla_rules") && error.message.includes("schema cache")) {
      return {
        ok: false,
        error: "Run supabase/migrations/0006_sla_escalation.sql in Supabase SQL Editor first.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/sla");
  revalidatePath("/admin/analytics");
  revalidatePath("/officer");

  return { ok: true, message: `Updated ${parsed.data.priority.toUpperCase()} SLA configuration.` };
}

/**
 * Triggers the idempotent `public.admin_run_sla_check()` RPC (Admin only).
 * Checks active complaints for SLA breaches, creates deduplicated escalations,
 * logs the run in `public.sla_job_runs`, and notifies admins.
 */
export async function adminTriggerSlaCheck(): Promise<
  FormState & {
    result?: {
      checked_count: number;
      breached_marked: number;
      escalations_created: number;
      notifications_sent: number;
    };
  }
> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in as an administrator." };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") {
    return { ok: false, error: "Only municipal administrators can run SLA checks." };
  }

  const { data, error } = await supabase.rpc("admin_run_sla_check");
  if (error) {
    if (error.message.includes("admin_run_sla_check")) {
      return {
        ok: false,
        error: "Run supabase/migrations/0006_sla_escalation.sql in Supabase SQL Editor to enable SLA checks.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/sla");
  revalidatePath("/admin/analytics");
  revalidatePath("/notifications");
  revalidatePath("/officer");

  const stats = (data ?? {}) as {
    status?: string;
    message?: string;
    error?: string;
    checked_count?: number;
    breached_marked?: number;
    escalations_created?: number;
    notifications_sent?: number;
  };

  if (stats.status === "skipped_locked") {
    return {
      ok: true,
      message: stats.message ?? "Another SLA check is already running. Please try again in a moment.",
    };
  }

  if (stats.status === "failed") {
    return {
      ok: false,
      error: stats.error
        ? `SLA job failed (logged to audit history): ${stats.error}`
        : "SLA check failed and was logged to job history.",
    };
  }

  return {
    ok: true,
    message: `SLA check completed: ${stats.checked_count ?? 0} active checked, ${stats.breached_marked ?? 0} newly breached, ${stats.escalations_created ?? 0} escalations created.`,
    result: {
      checked_count: stats.checked_count ?? 0,
      breached_marked: stats.breached_marked ?? 0,
      escalations_created: stats.escalations_created ?? 0,
      notifications_sent: stats.notifications_sent ?? 0,
    },
  };
}
