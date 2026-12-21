"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parseUuid } from "@/lib/validation";
import { executeDeleteOwnIssue } from "@/lib/delete-own-issue";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isInBhopal, MAX_PHOTO_BYTES, PHOTO_BUCKET } from "@/lib/constants";
import { evaluateComplaintAccess } from "@/lib/issue-access";
import type { FormState, UserRole } from "@/lib/types";

const NOT_CONFIGURED: FormState = {
  error:
    "Supabase isn't connected yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local to submit live reports.",
};

const createIssueSchema = z
  .object({
    categoryId: z.coerce.number().int().positive("Select an issue category"),
    title: z
      .string()
      .trim()
      .min(5, "Title must be at least 5 characters")
      .max(120, "Title must be 120 characters or fewer"),
    description: z
      .string()
      .trim()
      .min(10, "Describe the issue in at least 10 characters")
      .max(2000, "Description must be under 2000 characters"),
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    address: z.string().trim().max(240).optional(),
    ward: z.string().trim().max(80).optional(),
  })
  .refine((d) => isInBhopal(d.lat, d.lng), {
    path: ["lat"],
    message: "Selected pin is outside the Bhopal municipal area. Place the pin inside Bhopal.",
  });

export async function createIssue(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = createIssueSchema.safeParse({
    categoryId: formData.get("categoryId"),
    title: formData.get("title") ?? "",
    description: formData.get("description") ?? "",
    lat: formData.get("lat"),
    lng: formData.get("lng"),
    address: formData.get("address") ?? "",
    ward: formData.get("ward") ?? "",
  });

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted fields before submitting.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_PHOTO_BYTES) {
      return { fieldErrors: { photo: ["Photo must be 5 MB or smaller"] } };
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type)) {
      return { fieldErrors: { photo: ["Upload a JPG, PNG or WebP image"] } };
    }
  }

  if (!isSupabaseConfigured) return NOT_CONFIGURED;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/issues/new");
  }

  let photoUrl: string | null = null;
  if (photo instanceof File && photo.size > 0) {
    const ext = photo.name.split(".").pop()?.toLowerCase() || "jpg";
    const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
    const objectPath = `${user.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${safeExt}`;

    const { error: uploadError } = await supabase.storage.from(PHOTO_BUCKET).upload(objectPath, photo, {
      contentType: photo.type,
      upsert: false,
    });
    if (uploadError) {
      return { error: `Photo upload failed: ${uploadError.message}` };
    }
    // Store the private storage object path (`<userId>/<file>`). Signed URLs are minted at read time
    // only for authorized viewers (the reporting citizen or a municipal admin).
    photoUrl = objectPath;
  }

  const { data: inserted, error: insertError } = await supabase
    .from("issues")
    .insert({
      reporter_id: user.id,
      category_id: parsed.data.categoryId,
      title: parsed.data.title,
      description: parsed.data.description,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      address: parsed.data.address || null,
      ward: parsed.data.ward || null,
      photo_url: photoUrl,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    return { error: insertError?.message ?? "Could not save your report. Please try again." };
  }

  revalidatePath("/");
  revalidatePath("/issues");
  revalidatePath("/map");
  revalidatePath("/me");
  redirect(`/issues/${inserted.id}?submitted=1`);
}

async function verifyIssueInteractionAccess(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  issueId: string,
): Promise<boolean> {
  const [profileRes, officerRes, issueRes] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", userId).maybeSingle(),
    supabase.from("officers").select("is_active").eq("user_id", userId).maybeSingle(),
    supabase.from("issues").select("reporter_id, assigned_officer_id").eq("id", issueId).maybeSingle(),
  ]);

  if (!issueRes.data) return false;

  const role: UserRole =
    profileRes.data?.role === "admin"
      ? "admin"
      : profileRes.data?.role === "officer"
        ? "officer"
        : "citizen";

  return evaluateComplaintAccess(
    { id: userId, role, isActiveOfficer: role === "officer" && officerRes.data?.is_active === true },
    issueRes.data,
  ).allowed;
}

export async function toggleUpvote(issueId: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: "Connect Supabase to upvote issues." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/issues/${issueId}`)}`);
  }

  const allowed = await verifyIssueInteractionAccess(supabase, user.id, issueId);
  if (!allowed) {
    return { ok: false, error: "Access denied. You are not authorized to interact with this complaint." };
  }

  const { data: existing } = await supabase
    .from("upvotes")
    .select("issue_id")
    .eq("issue_id", issueId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase.from("upvotes").delete().eq("issue_id", issueId).eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("upvotes").insert({ issue_id: issueId, user_id: user.id });
    if (error) return { ok: false, error: error.message };
  }

  revalidatePath(`/issues/${issueId}`);
  revalidatePath("/issues");
  return { ok: true };
}

const commentSchema = z.object({
  issueId: z.string().uuid(),
  body: z.string().trim().min(2, "Write a comment before posting").max(1000, "Keep comments under 1000 characters"),
});

export async function addComment(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = commentSchema.safeParse({
    issueId: formData.get("issueId"),
    body: formData.get("body") ?? "",
  });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  if (!isSupabaseConfigured) return NOT_CONFIGURED;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/issues/${parsed.data.issueId}`)}`);
  }

  const allowed = await verifyIssueInteractionAccess(supabase, user.id, parsed.data.issueId);
  if (!allowed) {
    return { error: "Access denied. You are not authorized to comment on this complaint." };
  }

  const { error } = await supabase.from("comments").insert({
    issue_id: parsed.data.issueId,
    user_id: user.id,
    body: parsed.data.body,
  });

  if (error) return { error: error.message };

  revalidatePath(`/issues/${parsed.data.issueId}`);
  return { ok: true, message: "Comment posted" };
}

export async function deleteOwnIssue(issueId: string) {
  const validIssueId = parseUuid(issueId);
  if (!validIssueId) return;
  if (!isSupabaseConfigured) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const result = await executeDeleteOwnIssue(validIssueId, user.id, {
    fetchOwnReportedIssue: async (id) => {
      const { data, error } = await supabase
        .from("issues")
        .select("photo_url")
        .eq("id", id)
        .eq("reporter_id", user.id)
        .eq("status", "reported")
        .maybeSingle();
      return { data: (data as { photo_url: string | null } | null) ?? null, error };
    },
    deleteOwnReportedIssue: async (id) => {
      const { error } = await supabase
        .from("issues")
        .delete()
        .eq("id", id)
        .eq("reporter_id", user.id)
        .eq("status", "reported");
      return { error };
    },
    removeStoragePhoto: async (path) => {
      await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    },
  });

  if (!result.deleted) return;

  revalidatePath("/");
  revalidatePath("/issues");
  revalidatePath("/map");
  revalidatePath("/me");
  redirect("/me?notice=deleted");
}
