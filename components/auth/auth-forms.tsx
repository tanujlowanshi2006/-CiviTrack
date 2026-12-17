"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { ArrowRight, Check, KeyRound, LoaderCircle, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { requestPasswordReset, signIn, signUp, updatePassword } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Alert, Field } from "@/components/ui/field";
import type { FormState } from "@/lib/types";
import { cn, safeNext } from "@/lib/utils";

const INITIAL: FormState = {};

export function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const urlError = params.get("error");
  const [state, action, pending] = useActionState(signIn, INITIAL);

  return (
    <div className="animate-fade-up space-y-6">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.10)] px-3 py-1 text-xs font-semibold text-[#B4233C] ring-1 ring-inset ring-[#B4233C]/30">
          <ShieldCheck className="size-3.5 text-[#B4233C]" /> Citizen &amp; Official Portal
        </span>
        <h1 className="font-display text-3xl font-bold text-[#30151B]">Welcome back</h1>
        <p className="text-sm text-[#765B62]">
          Sign in to report civic issues in Bhopal and track updates on your complaints.
        </p>
      </div>

      {(state.error || urlError) && <Alert tone="error">{state.error ?? urlError}</Alert>}
      {state.ok && state.message && <Alert tone="success">{state.message}</Alert>}

      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />

        <Field
          name="email"
          type="email"
          label="Email address"
          placeholder="citizen@bhopal.in"
          autoComplete="email"
          icon={Mail}
          defaultValue={(state as { values?: { email?: string } }).values?.email ?? ""}
          error={state.fieldErrors?.email}
          required
        />

        <Field
          name="password"
          type="password"
          label="Password"
          placeholder="••••••••"
          autoComplete="current-password"
          icon={Lock}
          error={state.fieldErrors?.password}
          trailing={
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-[#B4233C] transition hover:text-[#7F1D2D]"
            >
              Forgot password?
            </Link>
          }
          required
        />

        <Button type="submit" variant="accent" size="lg" className="w-full" disabled={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" /> Signing in…
            </>
          ) : (
            <>
              Sign in <ArrowRight className="size-4 transition-transform group-hover/btn:translate-x-0.5" />
            </>
          )}
        </Button>
      </form>

      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-[rgba(180,35,60,0.16)]" />
        </div>
        <div className="relative flex justify-center">
          <span className="rounded-full bg-white/75 px-3 text-xs font-medium text-[#765B62]">New to CiviTrack?</span>
        </div>
      </div>

      <p className="text-center text-sm text-[#765B62]">
        Don&apos;t have an account?{" "}
        <Link
          href={`/signup${next !== "/me" ? `?next=${encodeURIComponent(next)}` : ""}`}
          className="font-semibold text-[#30151B] underline decoration-cyber-400 decoration-2 underline-offset-4 transition hover:text-[#B4233C]"
        >
          Create a citizen account
        </Link>
      </p>
    </div>
  );
}

function passwordScore(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Za-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score++;
  return score;
}

export function SignupForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [state, action, pending] = useActionState(signUp, INITIAL);
  const [pw, setPw] = useState("");
  const score = passwordScore(pw);

  return (
    <div className="animate-fade-up space-y-6">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.08)] px-3 py-1 text-xs font-semibold text-[#B4233C] ring-1 ring-inset ring-[#B4233C]/30">
          Bhopal Municipal Wards 1–85
        </span>
        <h1 className="font-display text-3xl font-bold text-[#30151B]">Create your citizen account</h1>
        <p className="text-sm text-[#765B62]">
          Report road damage, sanitation, lighting or water issues and follow every status change.
        </p>
      </div>

      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && state.message && <Alert tone="success">{state.message}</Alert>}

      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />

        <Field
          name="fullName"
          type="text"
          label="Full name"
          placeholder="Aarav Sharma"
          autoComplete="name"
          icon={User}
          defaultValue={(state as { values?: { fullName?: string } }).values?.fullName ?? ""}
          error={state.fieldErrors?.fullName}
          required
        />

        <Field
          name="email"
          type="email"
          label="Email address"
          placeholder="aarav@example.com"
          autoComplete="email"
          icon={Mail}
          defaultValue={(state as { values?: { email?: string } }).values?.email ?? ""}
          error={state.fieldErrors?.email}
          required
        />

        <div className="space-y-2">
          <Field
            name="password"
            type="password"
            label="Password"
            placeholder="At least 8 characters"
            autoComplete="new-password"
            icon={Lock}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            error={state.fieldErrors?.password}
            required
          />
          {pw.length > 0 && (
            <div className="space-y-1">
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((step) => (
                  <span
                    key={step}
                    className={cn(
                      "h-1.5 rounded-full transition-colors",
                      score >= step
                        ? score <= 2
                          ? "bg-amber-400"
                          : "bg-emerald-400"
                        : "bg-slate-700/70",
                    )}
                  />
                ))}
              </div>
              <p className="text-xs text-[#765B62]">
                Use 8+ characters with at least one letter and one number.
              </p>
            </div>
          )}
        </div>

        <Field
          name="confirm"
          type="password"
          label="Confirm password"
          placeholder="Repeat password"
          autoComplete="new-password"
          icon={KeyRound}
          error={state.fieldErrors?.confirm}
          required
        />

        <div className="space-y-1">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-[#FFF1F3]/85 p-3 ring-1 ring-inset ring-[rgba(180,35,60,0.16)] transition hover:ring-cyber-400/40">
            <input
              type="checkbox"
              name="terms"
              defaultChecked
              className="mt-0.5 size-4 rounded border-[rgba(180,35,60,0.16)] accent-[#B4233C]"
            />
            <span className="text-xs leading-relaxed text-[#765B62]">
              I agree to submit genuine civic reports with accurate Bhopal locations and respectful descriptions.
            </span>
          </label>
          {state.fieldErrors?.terms?.[0] && (
            <p className="text-[13px] font-medium text-[#B4233C]">{state.fieldErrors.terms[0]}</p>
          )}
        </div>

        <Button type="submit" variant="accent" size="lg" className="w-full" disabled={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" /> Creating account…
            </>
          ) : (
            <>
              Create citizen account <Check className="size-4" />
            </>
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-[#765B62]">
        Already registered?{" "}
        <Link
          href={`/login${next !== "/me" ? `?next=${encodeURIComponent(next)}` : ""}`}
          className="font-semibold text-[#30151B] underline decoration-cyber-400 decoration-2 underline-offset-4 transition hover:text-[#B4233C]"
        >
          Sign in instead
        </Link>
      </p>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, INITIAL);

  return (
    <div className="animate-fade-up space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-[#30151B]">Reset your password</h1>
        <p className="text-sm text-[#765B62]">
          Enter the email linked to your CiviTrack account and we&apos;ll send a secure reset link.
        </p>
      </div>

      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && state.message && <Alert tone="success">{state.message}</Alert>}

      <form action={action} className="space-y-4" noValidate>
        <Field
          name="email"
          type="email"
          label="Email address"
          placeholder="citizen@bhopal.in"
          autoComplete="email"
          icon={Mail}
          error={state.fieldErrors?.email}
          required
        />

        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" /> Sending link…
            </>
          ) : (
            <>
              Send reset link <ArrowRight className="size-4" />
            </>
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-[#765B62]">
        Remembered your password?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#30151B] underline decoration-cyber-400 decoration-2 underline-offset-4 transition hover:text-[#B4233C]"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, INITIAL);

  return (
    <div className="animate-fade-up space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-[#30151B]">Choose a new password</h1>
        <p className="text-sm text-[#765B62]">
          Set a strong password with at least 8 characters, a letter and a number.
        </p>
      </div>

      {state.error && <Alert tone="error">{state.error}</Alert>}

      <form action={action} className="space-y-4" noValidate>
        <Field
          name="password"
          type="password"
          label="New password"
          placeholder="At least 8 characters"
          autoComplete="new-password"
          icon={Lock}
          error={state.fieldErrors?.password}
          required
        />
        <Field
          name="confirm"
          type="password"
          label="Confirm new password"
          placeholder="Repeat new password"
          autoComplete="new-password"
          icon={KeyRound}
          error={state.fieldErrors?.confirm}
          required
        />
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" /> Updating…
            </>
          ) : (
            "Save new password"
          )}
        </Button>
      </form>
    </div>
  );
}
