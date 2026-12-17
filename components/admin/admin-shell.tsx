import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Landmark, LogIn } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { Logo } from "@/components/ui/logo";
import { ButtonLink } from "@/components/ui/button";
import { AdminNavLinks, AdminMobileDrawer, AdminUserBadge } from "./admin-nav-client";

async function AdminAuthSlot() {
  const session = await getSessionUser();

  if (!isSupabaseConfigured) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden items-center gap-1.5 rounded-full bg-saffron-500/15 px-3 py-1 text-xs font-semibold text-saffron-300 ring-1 ring-saffron-400/30 sm:inline-flex">
          <span className="size-1.5 rounded-full bg-saffron-400" /> Demo Admin Session
        </span>
        <span className="hidden sm:inline-flex">
          <ButtonLink href="/login?next=/admin" variant="light" size="sm">
            <LogIn className="size-3.5" /> Official Login
          </ButtonLink>
        </span>
        <AdminMobileDrawer userName="BMC Demo Officer" userEmail="demo-control@bhopal.gov.in" isDemo />
      </div>
    );
  }

  const name = session?.profile?.full_name || session?.email?.split("@")[0] || "Municipal Officer";
  const email = session?.email || "";
  const isAdmin = session?.profile?.role === "admin";

  return (
    <div className="flex items-center gap-2.5">
      <AdminUserBadge name={name} email={email} isAdmin={isAdmin} />
      <AdminMobileDrawer userName={name} userEmail={email} isDemo={false} />
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#FFF7F7] text-[#30151B]">
      {/* Top command bar */}
      <header className="sticky top-0 z-[1000] border-b border-[rgba(180,35,60,0.16)] bg-white/86 text-[#30151B] shadow-[0_10px_28px_-14px_rgba(127,29,45,0.14)] backdrop-blur-xl">
        <div className="tricolor h-[3px]" />
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex shrink-0 items-center gap-3">
            <Logo />
            <span className="hidden h-5 w-px bg-[rgba(180,35,60,0.18)] sm:inline-block lg:hidden 2xl:inline-block" />
            <span className="hidden items-center gap-1.5 rounded-lg bg-[rgba(220,38,60,0.07)] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#B4233C] uppercase ring-1 ring-[rgba(180,35,60,0.16)] sm:inline-flex lg:hidden 2xl:inline-flex">
              <Landmark className="size-3.5" /> BMC Command Desk
            </span>
          </div>

          <Suspense fallback={<div className="hidden h-9 w-72 lg:block" />}>
            <AdminNavLinks />
          </Suspense>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Link
              href="/"
              className="hidden items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold text-[#765B62] transition hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B] 2xl:inline-flex"
            >
              <ArrowLeft className="size-3.5" /> Citizen Portal
            </Link>
            <Suspense fallback={<div className="skeleton h-9 w-36 rounded-xl" />}>
              <AdminAuthSlot />
            </Suspense>
          </div>
        </div>

        {!isSupabaseConfigured && (
          <div className="border-t border-[rgba(180,35,60,0.14)] bg-[#FFF1F3] px-4 py-2 text-center text-xs text-[#765B62]">
            <strong className="font-semibold text-[#B4233C]">Interactive Demo Mode:</strong> Explore Bhopal municipal analytics, department routing, status updates and live map pins using sample dockets until Supabase is connected in{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#30151B] ring-1 ring-[rgba(180,35,60,0.18)]">.env.local</code>.
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[rgba(180,35,60,0.14)] bg-[#FFF1F3]/85 py-5 text-xs text-[#765B62] backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6 lg:px-8">
          <p>
            <strong className="font-semibold text-[#30151B]">CiviTrack Municipal Operations Console</strong> · Bhopal Municipal Corporation (Wards 1–85)
          </p>
          <div className="flex items-center gap-4">
            <Link href="/issues" className="font-medium transition hover:text-[#B4233C]">
              Public Ledger
            </Link>
            <Link href="/map" className="font-medium transition hover:text-[#B4233C]">
              City Map
            </Link>
            <Link href="/issues/new" className="font-medium transition hover:text-[#B4233C]">
              Citizen Filing
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
