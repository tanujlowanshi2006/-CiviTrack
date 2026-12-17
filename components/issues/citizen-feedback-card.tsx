"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, LoaderCircle, MessageSquareHeart, Send, Star } from "lucide-react";
import { submitComplaintFeedback } from "@/lib/actions/feedback";
import type { ComplaintFeedback } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Alert, inputClass } from "@/components/ui/field";

const RATING_LABELS: Record<number, string> = {
  1: "Very Dissatisfied",
  2: "Dissatisfied",
  3: "Satisfactory",
  4: "Good",
  5: "Excellent",
};

export function CitizenFeedbackCard({
  complaintId,
  initialFeedback,
  canSubmit,
  migrationPending = false,
}: {
  complaintId: string;
  initialFeedback: ComplaintFeedback | null;
  canSubmit: boolean;
  migrationPending?: boolean;
}) {
  const [feedback, setFeedback] = useState<ComplaintFeedback | null>(initialFeedback);
  const [rating, setRating] = useState<number>(0);
  const [hovered, setHovered] = useState<number>(0);
  const [comment, setComment] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const activeStars = hovered || rating;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (rating < 1 || rating > 5) {
      setError("Please select a star rating from 1 to 5 before submitting.");
      return;
    }

    const fd = new FormData();
    fd.set("complaintId", complaintId);
    fd.set("rating", String(rating));
    fd.set("comment", comment.trim());

    startTransition(async () => {
      const res = await submitComplaintFeedback(fd);
      if (!res.ok) {
        setError(res.error ?? "Could not submit your feedback. Please try again.");
        return;
      }
      if (res.feedback) {
        setFeedback(res.feedback);
      }
      setSuccessMsg(res.message ?? "Thank you! Your feedback has been recorded.");
    });
  };

  // Already submitted view (shown to complaint owner or admin)
  if (feedback) {
    return (
      <section
        aria-label="Submitted citizen feedback"
        className="glass-civic overflow-hidden rounded-3xl"
      >
        <div className="h-1 bg-gradient-to-r from-emerald-500 via-[#E85D75] to-[#B4233C]" />
        <div className="space-y-4 p-6 sm:p-8">
          {successMsg && <Alert tone="success">{successMsg}</Alert>}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-emerald-50/90 text-emerald-700 ring-1 ring-emerald-600/25">
                <CheckCircle2 className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-bold text-[#30151B]">Citizen Feedback Submitted</h2>
                <p className="text-xs text-[#765B62]">
                  Recorded on {formatDate(feedback.created_at)}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50/90 px-3 py-1.5 ring-1 ring-amber-600/25">
              <div className="flex items-center gap-0.5" aria-label={`Rated ${feedback.rating} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={cn(
                      "size-4",
                      n <= feedback.rating
                        ? "fill-amber-400 text-amber-800"
                        : "text-slate-600",
                    )}
                  />
                ))}
              </div>
              <span className="text-xs font-bold text-amber-800">
                {feedback.rating}/5 · {RATING_LABELS[feedback.rating] ?? "Rated"}
              </span>
            </div>
          </div>

          {feedback.comment ? (
            <div className="rounded-2xl bg-[#FFF7F7] p-4 text-sm leading-relaxed text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
              &ldquo;{feedback.comment}&rdquo;
            </div>
          ) : (
            <p className="text-xs text-[#765B62]">No additional written comment was added.</p>
          )}
        </div>
      </section>
    );
  }

  // Only the complaint owner can submit feedback
  if (!canSubmit) {
    return null;
  }

  return (
    <section
      aria-label="Rate complaint resolution"
      className="glass-civic overflow-hidden rounded-3xl"
    >
      <div className="h-1 bg-gradient-to-r from-amber-400 via-[#E85D75] to-[#B4233C]" />
      <form onSubmit={handleSubmit} className="space-y-5 p-6 sm:p-8" noValidate>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-amber-50/90 text-amber-800 ring-1 ring-amber-600/25">
            <MessageSquareHeart className="size-5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-[#30151B] sm:text-xl">
              Rate This Resolution
            </h2>
            <p className="mt-0.5 text-xs text-[#765B62] sm:text-sm">
              Your complaint has been marked resolved. Share your satisfaction rating to help Bhopal Municipal Corporation improve civic services.
            </p>
          </div>
        </div>

        {migrationPending && (
          <Alert tone="warning">
            Feedback submission requires running{" "}
            <code className="break-all font-mono text-xs">supabase/migrations/0005_complaint_feedback.sql</code>{" "}
            in Supabase SQL Editor.
          </Alert>
        )}

        {error && <Alert tone="error">{error}</Alert>}

        {/* Interactive 1–5 Star Selector */}
        <div className="space-y-2">
          <span className="block text-sm font-semibold text-[#30151B]">
            Overall Satisfaction <span className="text-[#B4233C]">*</span>
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="radiogroup"
              aria-label="Star rating"
              className="inline-flex items-center gap-1 rounded-2xl bg-[#FFF7F7] p-2 ring-1 ring-[rgba(180,35,60,0.16)]"
              onMouseLeave={() => setHovered(0)}
            >
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= activeStars;
                return (
                  <button
                    key={star}
                    type="button"
                    role="radio"
                    aria-checked={rating === star}
                    aria-label={`${star} ${star === 1 ? "star" : "stars"} — ${RATING_LABELS[star]}`}
                    disabled={isPending || migrationPending}
                    onMouseEnter={() => setHovered(star)}
                    onClick={() => {
                      setRating(star);
                      setError(null);
                    }}
                    className={cn(
                      "grid size-10 place-items-center rounded-xl transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-500",
                      filled ? "bg-amber-50/90" : "hover:bg-[rgba(220,38,60,0.07)]",
                    )}
                  >
                    <Star
                      className={cn(
                        "size-6 transition-colors",
                        filled ? "fill-amber-400 text-amber-800" : "text-slate-600",
                      )}
                    />
                  </button>
                );
              })}
            </div>
            <span className="text-sm font-semibold text-[#30151B]">
              {activeStars > 0 ? `${activeStars}/5 · ${RATING_LABELS[activeStars]}` : "Tap a star to rate"}
            </span>
          </div>
        </div>

        {/* Optional Written Comment */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor="citizen-feedback-comment" className="text-sm font-semibold text-[#30151B]">
              Written feedback <span className="font-normal text-[#765B62]">(optional)</span>
            </label>
            <span className="font-mono text-xs text-[#765B62]">{comment.length}/1000</span>
          </div>
          <textarea
            id="citizen-feedback-comment"
            rows={3}
            maxLength={1000}
            value={comment}
            disabled={isPending || migrationPending}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share how well the issue was resolved, response speed, or anything that could be improved…"
            className={inputClass}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[#765B62]">
            One feedback submission per resolved complaint. Your personal details stay private.
          </p>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={isPending || migrationPending || rating < 1}
          >
            {isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}
            Submit Feedback
          </Button>
        </div>
      </form>
    </section>
  );
}
