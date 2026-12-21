"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseUuid } from "@/lib/validation";
import { handleActionDbError } from "@/lib/action-errors";
import { createClient } from "@/lib/supabase/server";
import { isDemoModeAllowed, isSupabaseConfigured, SERVICE_UNAVAILABLE_MESSAGE } from "@/lib/supabase/config";
import { DEMO_ISSUES, getDemoHistory } from "@/lib/demo-data";
import type { FormState, StatusHistoryEntry, UserRole } from "@/lib/types";

const updateSchema = z.object({
  issueId: z.string().uuid("Invalid ticket ID"),
  status: z.enum(["reported", "acknowledged", "in_progress", "resolved", "rejected"]),
  priority: z.enum(["low", "medium", "high", "critical"]),
  departmentId: z.string().optional(),
  assignedOfficerId: z.string().optional(),
  note: z.string().trim().max(1000, "Note must be 1000 characters or fewer").optional(),
});

export interface AdminUpdateResult extends FormState {
  demoApplied?: boolean;
}

export async function adminUpdateComplaint(formData: FormData): Promise<AdminUpdateResult> {
  const parsed = updateSchema.safeParse({
    issueId: formData.get("issueId"),
    status: formData.get("status"),
    priority: formData.get("priority"),
    departmentId: formData.get("departmentId") ?? "",
    assignedOfficerId: formData.get("assignedOfficerId") ?? undefined,
    note: formData.get("note") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid complaint update payload.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const deptId =
    !parsed.data.departmentId || parsed.data.departmentId === "none" ? null : Number(parsed.data.departmentId);
  const hasOfficerField = formData.has("assignedOfficerId");
  const officerId =
    !parsed.data.assignedOfficerId || parsed.data.assignedOfficerId === "none"
      ? null
      : parsed.data.assignedOfficerId;

  if (!isSupabaseConfigured) {
    if (!isDemoModeAllowed) {
      return { ok: false, error: SERVICE_UNAVAILABLE_MESSAGE };
    }
    return {
      ok: true,
      demoApplied: true,
      message: "Updated in interactive demo session (connect Supabase in .env.local to persist to Postgres).",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Your session expired. Please sign in again." };
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") {
    return { ok: false, error: "Access denied. Only municipal administrators can modify complaints." };
  }

  const { data: current, error: fetchErr } = await supabase
    .from("issues")
    .select("status, priority, department_id, resolution_note")
    .eq("id", parsed.data.issueId)
    .maybeSingle();

  if (fetchErr) {
    return {
      ok: false,
      error: handleActionDbError("adminUpdateComplaint:fetch", fetchErr, "Could not load complaint details. Please try again."),
    };
  }
  if (!current) {
    return { ok: false, error: "Complaint not found." };
  }

  // 1) Update priority, department assignment, optional officer assignment, and optional resolution note
  const patch: Record<string, unknown> = {
    priority: parsed.data.priority,
    department_id: deptId,
  };
  if (hasOfficerField) {
    patch.assigned_officer_id = officerId;
  }
  if (parsed.data.note && (parsed.data.status === "resolved" || parsed.data.status === "rejected")) {
    patch.resolution_note = parsed.data.note;
  }

  let { error: patchErr } = await supabase.from("issues").update(patch).eq("id", parsed.data.issueId);
  // Graceful fallback if migration 0004 hasn't been executed yet and assigned_officer_id doesn't exist
  if (patchErr && hasOfficerField && patchErr.message.includes("assigned_officer_id")) {
    delete patch.assigned_officer_id;
    const retry = await supabase.from("issues").update(patch).eq("id", parsed.data.issueId);
    patchErr = retry.error;
  }
  if (patchErr) {
    return {
      ok: false,
      error: handleActionDbError("adminUpdateComplaint:patch", patchErr, "Could not update complaint details. Please try again."),
    };
  }

  // 2) If status changed, invoke the database RPC so status_history logs the admin note atomically
  if (current.status !== parsed.data.status) {
    const { error: rpcErr } = await supabase.rpc("update_issue_status", {
      p_issue_id: parsed.data.issueId,
      p_status: parsed.data.status,
      p_note: parsed.data.note || null,
    });
    if (rpcErr) {
      return {
        ok: false,
        error: handleActionDbError("adminUpdateComplaint:status", rpcErr, "Could not update complaint status. Please try again."),
      };
    }
  }

  revalidatePath("/");
  revalidatePath("/issues");
  revalidatePath(`/issues/${parsed.data.issueId}`);
  revalidatePath("/map");
  revalidatePath("/me");
  revalidatePath("/notifications");
  revalidatePath("/admin");
  revalidatePath("/admin/issues");
  revalidatePath("/admin/analytics");
  revalidatePath("/admin/wards");
  revalidatePath("/admin/officers");
  revalidatePath("/officer");

  return { ok: true, message: "Complaint docket updated and logged." };
}

export async function adminDeleteComplaint(issueId: string): Promise<AdminUpdateResult> {
  const validIssueId = parseUuid(issueId);
  if (!validIssueId) {
    return { ok: false, error: "Invalid complaint ID." };
  }

  if (!isSupabaseConfigured) {
    if (!isDemoModeAllowed) {
      return { ok: false, error: SERVICE_UNAVAILABLE_MESSAGE };
    }
    return {
      ok: true,
      demoApplied: true,
      message: "Removed from demo view (connect Supabase to persist deletions).",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in as an administrator." };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") {
    return { ok: false, error: "Only administrators can delete complaints." };
  }

  const { error } = await supabase.from("issues").delete().eq("id", validIssueId);
  if (error) {
    return {
      ok: false,
      error: handleActionDbError("adminDeleteComplaint", error, "Could not delete complaint. Please try again."),
    };
  }

  revalidatePath("/");
  revalidatePath("/issues");
  revalidatePath("/map");
  revalidatePath("/admin");
  revalidatePath("/admin/issues");

  return { ok: true, message: "Complaint deleted." };
}

/**
 * Fetches chronological status_history for the Admin Dispatch Drawer so admins
 * can audit every status transition and remark right alongside the dispatch controls.
 */
export async function adminGetIssueHistory(issueId: string): Promise<{
  ok: boolean;
  history: StatusHistoryEntry[];
  error?: string;
}> {
  if (!isSupabaseConfigured) {
    if (!isDemoModeAllowed) {
      return { ok: false, history: [], error: SERVICE_UNAVAILABLE_MESSAGE };
    }
    const found = DEMO_ISSUES.find((i) => i.id === issueId);
    return { ok: true, history: found ? getDemoHistory(found) : [] };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, history: [], error: "Please sign in as an administrator." };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") {
    return { ok: false, history: [], error: "Only municipal administrators can view admin history." };
  }

  const { data: rawRows, error } = await supabase
    .from("status_history")
    .select("*")
    .eq("issue_id", issueId)
    .order("changed_at", { ascending: true });

  if (error) {
    return {
      ok: false,
      history: [],
      error: handleActionDbError("adminGetIssueHistory", error, "Could not load complaint status history. Please try again."),
    };
  }

  const rows = (rawRows ?? []) as StatusHistoryEntry[];
  const actorIds = Array.from(new Set(rows.map((r) => r.changed_by).filter((id): id is string => Boolean(id))));
  const actorMap = new Map<string, { full_name: string; role: UserRole }>();

  if (actorIds.length > 0) {
    const { data: profiles } = await supabase.from("profiles").select("id, full_name, role").in("id", actorIds);
    for (const p of profiles ?? []) {
      const role: UserRole =
        p.role === "admin" ? "admin" : p.role === "officer" ? "officer" : "citizen";
      actorMap.set(p.id, {
        full_name: p.full_name || "Official",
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

const saveOfficerSchema = z.object({
  userId: z.string().uuid("Select a valid registered user"),
  departmentId: z.coerce.number().int().positive("Select a department"),
  designation: z
    .string()
    .trim()
    .min(2, "Designation must be at least 2 characters")
    .max(100, "Designation must be 100 characters or fewer"),
  isActive: z.boolean(),
});

/**
 * Promotes a registered citizen to `officer` (or updates an existing officer's department,
 * designation, and active status). Enforces admin role on both server and database RLS.
 */
export async function adminSaveOfficer(formData: FormData): Promise<AdminUpdateResult> {
  const parsed = saveOfficerSchema.safeParse({
    userId: formData.get("userId"),
    departmentId: formData.get("departmentId"),
    designation: formData.get("designation") || "Field Officer",
    isActive: formData.get("isActive") !== "false",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Please check the officer details and try again.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  if (!isSupabaseConfigured) {
    if (!isDemoModeAllowed) {
      return { ok: false, error: SERVICE_UNAVAILABLE_MESSAGE };
    }
    return { ok: true, demoApplied: true, message: "Officer saved in preview mode." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in as an administrator." };

  const { data: adminProfile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (adminProfile?.role !== "admin") {
    return { ok: false, error: "Only municipal administrators can manage officers." };
  }

  // Prevent accidentally demoting an admin account into an officer
  const { data: targetProfile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", parsed.data.userId)
    .maybeSingle();

  if (!targetProfile) {
    return { ok: false, error: "Selected user profile was not found." };
  }
  if (targetProfile.role === "admin") {
    return { ok: false, error: "Admin accounts cannot be converted to officer accounts." };
  }

  // 1) Set profile role to 'officer'
  if (targetProfile.role !== "officer") {
    const { error: roleErr } = await supabase
      .from("profiles")
      .update({ role: "officer" })
      .eq("id", parsed.data.userId);
    if (roleErr) {
      return {
        ok: false,
        error: handleActionDbError("adminSaveOfficer:role", roleErr, "Could not update user role. Please try again."),
      };
    }
  }

  // 2) Upsert into public.officers
  const { error: upsertErr } = await supabase.from("officers").upsert(
    {
      user_id: parsed.data.userId,
      department_id: parsed.data.departmentId,
      designation: parsed.data.designation,
      is_active: parsed.data.isActive,
    },
    { onConflict: "user_id" },
  );

  if (upsertErr) {
    return {
      ok: false,
      error: handleActionDbError("adminSaveOfficer:upsert", upsertErr, "Could not save officer details. Please try again."),
    };
  }

  revalidatePath("/admin/officers");
  revalidatePath("/admin/analytics");
  revalidatePath("/admin/issues");
  revalidatePath("/admin");
  revalidatePath("/officer");

  return { ok: true, message: "Officer roster updated." };
}

/**
 * Removes an officer from `public.officers` and reverts their `profiles.role` to `'citizen'`.
 * Existing complaints remain intact (`assigned_officer_id` becomes `null` via FK `on delete set null`).
 */
export async function adminDemoteOfficer(officerUserId: string): Promise<AdminUpdateResult> {
  if (!z.string().uuid().safeParse(officerUserId).success) {
    return { ok: false, error: "Invalid officer ID." };
  }
  if (!isSupabaseConfigured) {
    if (!isDemoModeAllowed) {
      return { ok: false, error: SERVICE_UNAVAILABLE_MESSAGE };
    }
    return { ok: true, demoApplied: true, message: "Officer removed in preview mode." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in as an administrator." };

  const { data: adminProfile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (adminProfile?.role !== "admin") {
    return { ok: false, error: "Only municipal administrators can remove officers." };
  }

  const { error: delErr } = await supabase.from("officers").delete().eq("user_id", officerUserId);
  if (delErr) {
    return {
      ok: false,
      error: handleActionDbError("adminDemoteOfficer:delete", delErr, "Could not remove officer from roster. Please try again."),
    };
  }

  const { error: roleErr } = await supabase
    .from("profiles")
    .update({ role: "citizen" })
    .eq("id", officerUserId);
  if (roleErr) {
    return {
      ok: false,
      error: handleActionDbError("adminDemoteOfficer:role", roleErr, "Could not revert officer role. Please try again."),
    };
  }

  revalidatePath("/admin/officers");
  revalidatePath("/admin/analytics");
  revalidatePath("/admin/issues");
  revalidatePath("/admin");
  revalidatePath("/officer");

  return { ok: true, message: "Officer removed and reverted to citizen role." };
}
