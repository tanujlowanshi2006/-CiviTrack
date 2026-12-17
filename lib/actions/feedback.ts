"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { ComplaintFeedback, FormState } from "@/lib/types";

const feedbackSchema = z.object({
  complaintId: z.string().uuid("Invalid complaint ID"),
  rating: z.coerce
    .number()
    .int("Rating must be a whole number")
    .min(1, "Select a rating between 1 and 5 stars")
    .max(5, "Select a rating between 1 and 5 stars"),
  comment: z
    .string()
    .trim()
    .max(1000, "Comment must be 1000 characters or fewer")
    .optional(),
});

export interface SubmitFeedbackResult extends FormState {
  feedback?: ComplaintFeedback;
}

/**
 * Submits a 1–5 star citizen rating and optional comment for a resolved complaint.
 * Enforces:
 *  - Authenticated citizen session
 *  - Rating 1..5 validation
 *  - Complaint ownership (`reporter_id === user.id`)
 *  - Complaint resolved status (`status === 'resolved'`)
 *  - Single submission per complaint (DB UNIQUE constraint + friendly duplicate check)
 */
export async function submitComplaintFeedback(formData: FormData): Promise<SubmitFeedbackResult> {
  const parsed = feedbackSchema.safeParse({
    complaintId: formData.get("complaintId"),
    rating: formData.get("rating"),
    comment: formData.get("comment") ?? "",
  });

  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    return {
      ok: false,
      error: fieldErrors.rating?.[0] ?? fieldErrors.comment?.[0] ?? "Please select a valid star rating.",
      fieldErrors,
    };
  }

  if (!isSupabaseConfigured) {
    return {
      ok: false,
      error: "Connect Supabase in .env.local to save citizen feedback.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to submit feedback." };
  }

  // Server-side ownership and resolved-status verification (in addition to DB RLS & trigger)
  const { data: issue, error: issueErr } = await supabase
    .from("issues")
    .select("id, reporter_id, status")
    .eq("id", parsed.data.complaintId)
    .maybeSingle();

  if (issueErr || !issue) {
    return { ok: false, error: "Complaint not found." };
  }

  if (issue.reporter_id !== user.id) {
    return { ok: false, error: "Only the citizen who filed this complaint can submit feedback." };
  }

  if (issue.status !== "resolved") {
    return { ok: false, error: "Feedback can only be submitted after the complaint is resolved." };
  }

  const { data: inserted, error: insertErr } = await supabase
    .from("complaint_feedback")
    .insert({
      complaint_id: parsed.data.complaintId,
      citizen_id: user.id,
      rating: parsed.data.rating,
      comment: parsed.data.comment || null,
    })
    .select("id, complaint_id, citizen_id, rating, comment, created_at, updated_at")
    .single();

  if (insertErr) {
    if (insertErr.code === "23505" || insertErr.message.toLowerCase().includes("duplicate")) {
      return {
        ok: false,
        error: "You have already submitted feedback for this complaint.",
      };
    }
    if (
      insertErr.message.includes("complaint_feedback") &&
      (insertErr.message.includes("schema cache") || insertErr.message.includes("does not exist"))
    ) {
      return {
        ok: false,
        error: "Feedback storage is awaiting database migration (0005_complaint_feedback.sql).",
      };
    }
    return { ok: false, error: insertErr.message };
  }

  revalidatePath(`/issues/${parsed.data.complaintId}`);
  revalidatePath("/admin/feedback");
  revalidatePath("/admin/analytics");

  return {
    ok: true,
    message: "Thank you! Your feedback has been recorded.",
    feedback: inserted as ComplaintFeedback,
  };
}
