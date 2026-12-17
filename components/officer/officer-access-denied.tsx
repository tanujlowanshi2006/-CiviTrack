import { ArrowLeft, Briefcase, ShieldAlert } from "lucide-react";
import { signOut } from "@/lib/actions/auth";
import { Button, ButtonLink } from "@/components/ui/button";

export function OfficerAccessDenied({
  email,
  reason,
}: {
  email: string;
  reason: "not_officer" | "inactive" | "migration_pending";
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <div className="overflow-hidden rounded-3xl border border-[rgba(180,35,60,0.16)] bg-white/75 shadow-[0_24px_54px_-20px_rgba(127,29,45,0.16),0_0_32px_-16px_rgba(168,50,74,0.28)] backdrop-blur-xl">
        <div className="h-1 bg-gradient-to-r from-[#B4233C] via-[#E85D75] to-[#B4233C]" />
        <div className="space-y-6 p-5 sm:p-9">
          <div className="flex flex-col items-start gap-4 sm:flex-row">
            <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-[#FFF1F3] text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]">
              <ShieldAlert className="size-6" />
            </span>
            <div className="min-w-0">
              <span className="text-xs font-bold tracking-[0.16em] text-[#B4233C] uppercase">
                Officer Portal Access Control
              </span>
              <h1 className="mt-1 break-words font-display text-xl font-bold text-[#30151B] sm:text-3xl">
                {reason === "inactive"
                  ? "Officer account is currently inactive"
                  : reason === "migration_pending"
                    ? "Officer module awaiting database setup"
                    : "Municipal Officer role required"}
              </h1>
              <p className="mt-1.5 break-words text-sm leading-relaxed text-[#765B62]">
                {reason === "inactive" ? (
                  <>
                    Your account (<strong className="break-all font-semibold text-[#30151B]">{email}</strong>) is currently marked inactive in the BMC officer roster. Contact a municipal administrator to reactivate your assignment.
                  </>
                ) : reason === "migration_pending" ? (
                  <>
                    Run <code className="break-all rounded bg-[#FFF1F3] px-1.5 py-0.5 font-mono text-xs text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">supabase/migrations/0004_department_officers.sql</code> in Supabase SQL Editor to enable the Officer Portal.
                  </>
                ) : (
                  <>
                    You are signed in as <strong className="break-all font-semibold text-[#30151B]">{email}</strong>. Only active BMC field officers assigned by a municipal administrator can access the Officer Workspace.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <ButtonLink
              href="/me"
              variant="secondary"
              size="md"
            >
              <ArrowLeft className="size-4" /> Citizen Dashboard
            </ButtonLink>
            <form action={signOut}>
              <Button
                type="submit"
                variant="primary"
                size="md"
              >
                <Briefcase className="size-4" /> Switch Account
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
