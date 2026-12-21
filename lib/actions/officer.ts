"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseUuid } from "@/lib/validation";
import { createClient } from "@/lib/supabase/server";
import { isDemoModeAllowed, isSupabaseConfigured, SERVICE_UNAVAILABLE_MESSAGE } from "@/lib/supabase/config";
import type { FormState, StatusHistoryEntry, UserRole } from "@/lib/types";

const officerUpdateSchema = z
  .object({
    issueId: z.string().uuid("Invalid complaint ID"),
    status: z.enum(["acknowledged", "in_progress", "resolved", "rejected"]),
    note: z.string().trim().max(1000, "Remarks must be 1000 characters or fewer").optional(),
  })
  .refine((d) => d.status !== "rejected" || (d.note && d.note.trim().length > 0), {
    path: ["note"],
    message: "Official remarks are mandatory when rejecting a complaint.",
  });

/**
 * Allows an active municipal officer to update status and add remarks
 * strictly on complaints currently assigned to them (`assigned_officer_id = auth.uid()`).
 * Enforced in application code AND database RLS / triggers / RPC.
 */
export async function officerUpdateAssignedComplaint(formData: FormData): Promise<FormState> {
  const parsed = officerUpdateSchema.safeParse({
    issueId: formData.get("issueId"),
    status: formData.get("status"),
    note: formData.get("note") ?? "",
  });

  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    return {
      ok: false,
      error: fieldErrors.note?.[0] ?? "Please review the status and remarks before saving.",
      fieldErrors,
    };
  }

  if (!isSupabaseConfigured) {
    if (!isDemoModeAllowed) {
      return { ok: false, error: SERVICE_UNAVAILABLE_MESSAGE };
    }
    return { ok: true, message: "Updated in preview mode." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Your session expired. Please sign in again." };
  }

  // Verify active officer profile + ownership of this complaint
  const [profileRes, officerRes, issueRes] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase.from("officers").select("is_active").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("issues")
      .select("id, status, assigned_officer_id")
      .eq("id", parsed.data.issueId)
      .maybeSingle(),
  ]);

  if (profileRes.data?.role !== "officer" || !officerRes.data?.is_active) {
    return { ok: false, error: "Access denied. Only active municipal officers can perform this action." };
  }

  if (!issueRes.data || issueRes.data.assigned_officer_id !== user.id) {
    return { ok: false, error: "You can only update complaints assigned to you." };
  }

  const { error: rpcErr } = await supabase.rpc("update_issue_status", {
    p_issue_id: parsed.data.issueId,
    p_status: parsed.data.status,
    p_note: parsed.data.note?.trim() || null,
  });

  if (rpcErr) {
    return { ok: false, error: rpcErr.message };
  }

  revalidatePath("/officer");
  revalidatePath(`/issues/${parsed.data.issueId}`);
  revalidatePath("/issues");
  revalidatePath("/notifications");
  revalidatePath("/admin");
  revalidatePath("/admin/issues");
  revalidatePath("/admin/analytics");
  revalidatePath("/admin/wards");
  revalidatePath("/admin/officers");

  return { ok: true, message: "Complaint status updated and logged to history." };
}

/**
 * Fetches chronological status history strictly for a complaint assigned to the signed-in officer.
 */
export async function officerGetAssignedIssueHistory(issueId: string): Promise<{
  ok: boolean;
  history: StatusHistoryEntry[];
  error?: string;
}> {
  const validIssueId = parseUuid(issueId);
  if (!validIssueId) {
    return { ok: false, history: [], error: "Invalid complaint ID." };
  }

  if (!isSupabaseConfigured) {
    if (!isDemoModeAllowed) {
      return { ok: false, history: [], error: SERVICE_UNAVAILABLE_MESSAGE };
    }
    return { ok: true, history: [] };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, history: [], error: "Sign in required." };

  const [profileRes, officerRes, issueRes] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase.from("officers").select("is_active").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("issues")
      .select("assigned_officer_id")
      .eq("id", validIssueId)
      .maybeSingle(),
  ]);

  if (profileRes.data?.role !== "officer" || !officerRes.data?.is_active) {
    return { ok: false, history: [], error: "Access denied. Only active municipal officers can view assigned history." };
  }

  if (!issueRes.data || issueRes.data.assigned_officer_id !== user.id) {
    return { ok: false, history: [], error: "Complaint is not assigned to your account." };
  }

  const { data: rawRows, error } = await supabase
    .from("status_history")
    .select("*")
    .eq("issue_id", validIssueId)
    .order("changed_at", { ascending: true });

  if (error) return { ok: false, history: [], error: error.message };

  const rows = (rawRows ?? []) as StatusHistoryEntry[];
  const hasActors = rows.some((r) => Boolean(r.changed_by));
  const actorMap = new Map<string, { full_name: string; role: UserRole }>();

  if (hasActors) {
    const { data: profiles } = await supabase.rpc("get_issue_actor_profiles", {
      p_issue_id: validIssueId,
    });
    const actorRows = (profiles ?? []) as Array<{
      id: string;
      display_name: string;
      role: string;
    }>;
    for (const p of actorRows) {
      const role: UserRole =
        p.role === "admin" ? "admin" : p.role === "officer" ? "officer" : "citizen";
      actorMap.set(p.id, {
        full_name: p.display_name,
        role,
      });
    }
  }

  return {
    ok: true,
    history: rows.map((r) => ({
      ...r,
      actor: r.changed_by ? (actorMap.get(r.changed_by) ?? null) : null,
    })),
  };
}
