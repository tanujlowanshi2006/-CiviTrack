"use client";

import Link from "next/link";
import { useActionState, useOptimistic, useRef, useState, useTransition } from "react";
import { Check, Copy, LoaderCircle, MessageSquare, Send, ShieldCheck, ThumbsUp } from "lucide-react";
import { addComment, toggleUpvote } from "@/lib/actions/issues";
import { Button } from "@/components/ui/button";
import { Alert, inputClass } from "@/components/ui/field";
import type { CommentWithAuthor, FormState } from "@/lib/types";
import { cn, formatDate, initials } from "@/lib/utils";

export function UpvoteButton({
  issueId,
  initialCount,
  initialUpvoted,
  isSignedIn,
  isDemo,
}: {
  issueId: string;
  initialCount: number;
  initialUpvoted: boolean;
  isSignedIn: boolean;
  isDemo: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [localDemoVoted, setLocalDemoVoted] = useState(false);
  const [optimistic, setOptimistic] = useOptimistic(
    { count: initialCount, upvoted: initialUpvoted },
    (curr, nextUpvoted: boolean) => ({
      upvoted: nextUpvoted,
      count: curr.count + (nextUpvoted ? 1 : -1),
    }),
  );

  const upvoted = isDemo ? localDemoVoted : optimistic.upvoted;
  const count = isDemo ? initialCount + (localDemoVoted ? 1 : 0) : optimistic.count;

  const handleClick = () => {
    if (isDemo) {
      setLocalDemoVoted((v) => !v);
      return;
    }
    if (!isSignedIn) return;
    startTransition(async () => {
      setOptimistic(!optimistic.upvoted);
      await toggleUpvote(issueId);
    });
  };

  if (!isDemo && !isSignedIn) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/issues/${issueId}`)}`}
        className="inline-flex items-center gap-2 rounded-xl bg-white/75 px-4 py-2.5 text-sm font-semibold text-[#30151B] shadow-sm ring-1 ring-inset ring-[rgba(180,35,60,0.16)] transition hover:bg-[rgba(220,38,60,0.07)]"
      >
        <ThumbsUp className="size-4 text-saffron-600" />
        Upvote ({initialCount})
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-pressed={upvoted}
      className={cn(
        "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[0.97]",
        upvoted
          ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-[0_6px_20px_-4px_rgb(6_182_212/0.55)] ring-1 ring-[rgba(180,35,60,0.16)]"
          : "bg-white/75 text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] hover:bg-[#FFF1F3] hover:ring-cyber-400/40",
      )}
    >
      <ThumbsUp className={cn("size-4", upvoted ? "fill-white text-white" : "text-[#B4233C]")} />
      {upvoted ? "Upvoted · Me too" : "Upvote · Me too"}
      <span className={cn("rounded-full px-2 py-0.5 font-mono text-xs", upvoted ? "bg-[rgba(220,38,60,0.07)]" : "bg-[#FFF7F7] text-[#B4233C]")}>
        {count}
      </span>
    </button>
  );
}

export function CopyLinkButton() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="inline-flex items-center gap-2 rounded-xl bg-white/75 px-3.5 py-2.5 text-sm font-semibold text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] transition hover:bg-[#FFF1F3] hover:ring-cyber-400/40"
    >
      {copied ? <Check className="size-4 text-emerald-700" /> : <Copy className="size-4 text-[#B4233C]" />}
      {copied ? "Link copied" : "Share ticket"}
    </button>
  );
}

const INITIAL_COMMENT: FormState = {};

export function CommentsSection({
  issueId,
  comments,
  isSignedIn,
  isDemo,
}: {
  issueId: string;
  comments: CommentWithAuthor[];
  isSignedIn: boolean;
  isDemo: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const res = await addComment(prev, fd);
    if (res.ok) formRef.current?.reset();
    return res;
  }, INITIAL_COMMENT);

  return (
    <section className="glass-civic space-y-5 rounded-3xl p-6 sm:p-8">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[#30151B]">
          <MessageSquare className="size-5 text-[#B4233C]" /> Citizen &amp; official updates ({comments.length})
        </h2>
      </div>

      {comments.length === 0 ? (
        <p className="rounded-2xl bg-[#FFF7F7] p-5 text-sm text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)]">
          No updates posted on this ticket yet. Have local context or an on-ground observation? Leave a note below.
        </p>
      ) : (
        <ul className="space-y-3">
          {comments.map((c) => {
            const name = c.author?.full_name || "Bhopal Citizen";
            const isAdmin = c.author?.role === "admin";
            return (
              <li
                key={c.id}
                className={cn(
                  "rounded-2xl p-4 ring-1 ring-inset",
                  isAdmin ? "bg-[rgba(220,38,60,0.10)] ring-[#B4233C]/25" : "bg-[#FFF1F3]/85 ring-[rgba(180,35,60,0.16)]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-[#B4233C] to-[#E85D75] text-xs font-bold text-white">
                      {initials(name)}
                    </span>
                    <div>
                      <span className="text-sm font-semibold text-[#30151B]">{name}</span>
                      {isAdmin && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-[rgba(220,38,60,0.10)] px-2 py-0.5 text-[10px] font-bold text-[#B4233C] uppercase ring-1 ring-[#B4233C]/30">
                          <ShieldCheck className="size-3 text-[#B4233C]" /> Official
                        </span>
                      )}
                    </div>
                  </div>
                  <time className="text-xs text-[#765B62]">{formatDate(c.created_at, true)}</time>
                </div>
                <p className="mt-2.5 pl-10 text-sm leading-relaxed text-[#765B62]">{c.body}</p>
              </li>
            );
          })}
        </ul>
      )}

      {isSignedIn ? (
        <form ref={formRef} action={action} className="space-y-3 pt-2">
          <input type="hidden" name="issueId" value={issueId} />
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <textarea
            name="body"
            rows={3}
            maxLength={1000}
            placeholder="Add a helpful update, landmark note or status confirmation…"
            className={inputClass}
            required
          />
          {state.fieldErrors?.body?.[0] && (
            <p className="text-xs font-medium text-rose-600">{state.fieldErrors.body[0]}</p>
          )}
          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="md" disabled={pending}>
              {pending ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" /> Posting…
                </>
              ) : (
                <>
                  <Send className="size-4" /> Post comment
                </>
              )}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FFF1F3]/85 p-4 text-sm text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)]">
          <span>
            {isDemo
              ? "Sample preview issue — connect Supabase and sign in to post live comments."
              : "Sign in to comment or add field updates on this complaint."}
          </span>
          <Link
            href={`/login?next=${encodeURIComponent(`/issues/${issueId}`)}`}
            className="font-semibold text-saffron-600 hover:underline"
          >
            Sign in &rarr;
          </Link>
        </div>
      )}
    </section>
  );
}
