import { ArrowLeft, KeyRound, ShieldAlert, Terminal } from "lucide-react";
import { signOut } from "@/lib/actions/auth";
import { Button, ButtonLink } from "@/components/ui/button";

export function AdminAccessDenied({ email }: { email: string }) {
  const sqlSnippet = `update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = '${email || "you@example.com"}');`;

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <div className="glass-civic overflow-hidden rounded-3xl">
        <div className="tricolor h-1" />
        <div className="space-y-6 p-5 sm:p-9">
          <div className="flex flex-col items-start gap-4 sm:flex-row">
            <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-[#FFF1F3] text-[#B4233C] ring-1 ring-[#B4233C]/28">
              <ShieldAlert className="size-6" />
            </span>
            <div className="min-w-0">
              <span className="text-xs font-bold tracking-[0.16em] text-[#B4233C] uppercase">
                Role-Based Access Control
              </span>
              <h1 className="mt-1 break-words font-display text-xl font-bold text-[#30151B] sm:text-3xl">
                Municipal Administrator privileges required
              </h1>
              <p className="mt-1.5 break-words text-sm leading-relaxed text-[#765B62]">
                You are currently signed in as <strong className="break-all font-semibold text-[#30151B]">{email}</strong> with the{" "}
                <code className="rounded bg-[#FFF1F3] px-1.5 py-0.5 font-mono text-xs text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.18)]">citizen</code> role. Only accounts granted the{" "}
                <code className="rounded bg-[#FFF1F3] px-1.5 py-0.5 font-mono text-xs text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.18)]">admin</code> role can manage BMC dockets.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl bg-[#FFF1F3] p-5 text-[#30151B] ring-1 ring-[rgba(180,35,60,0.18)]">
            <p className="flex items-center gap-2 text-xs font-semibold text-[#7F1D2D]">
              <Terminal className="size-4 text-[#B4233C]" /> Promote this account in Supabase SQL Editor:
            </p>
            <pre className="overflow-x-auto rounded-xl bg-white p-3.5 font-mono text-xs leading-relaxed text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
              {sqlSnippet}
            </pre>
            <p className="text-[11px] text-[#765B62]">
              Run the query above in your Supabase Dashboard &rarr; SQL Editor, then refresh this page.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <ButtonLink href="/me" variant="secondary" size="md">
              <ArrowLeft className="size-4" /> Go to My Citizen Dashboard
            </ButtonLink>
            <form action={signOut}>
              <Button type="submit" variant="primary" size="md">
                <KeyRound className="size-4" /> Switch to Admin Account
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
