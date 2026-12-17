"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  ClipboardList,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  ShieldCheck,
  Timer,
  Users,
  X,
} from "lucide-react";
import { signOut } from "@/lib/actions/auth";
import { cn, initials } from "@/lib/utils";
import { Logo } from "@/components/ui/logo";

export const ADMIN_NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3, exact: false },
  { href: "/admin/sla", label: "SLA", icon: Timer, exact: false },
  { href: "/admin/wards", label: "Wards", icon: Compass, exact: false },
  { href: "/admin/officers", label: "Officers", icon: Users, exact: false },
  { href: "/admin/feedback", label: "Feedback", icon: MessageSquareHeart, exact: false },
  { href: "/admin/issues", label: "Complaints", icon: ClipboardList, exact: false },
];

function isNavActive(pathname: string, href: string, exact: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNavLinks() {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin sections" className="hidden items-center gap-1 rounded-2xl bg-white/75 p-1 ring-1 ring-[rgba(180,35,60,0.16)] backdrop-blur-md lg:flex">
      {ADMIN_NAV.map((item) => {
        const active = isNavActive(pathname, item.href, item.exact);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[12px] font-semibold transition xl:gap-1.5 xl:px-3 xl:text-[13px]",
              active
                ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-[0_4px_16px_-4px_rgba(180,35,60,0.42)] ring-1 ring-inset ring-[rgba(180,35,60,0.16)]"
                : "text-[#765B62] hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]",
            )}
          >
            <Icon className={cn("size-4", active ? "text-white" : "text-[#765B62]")} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminUserBadge({
  name,
  email,
  isAdmin,
}: {
  name: string;
  email: string;
  isAdmin: boolean;
}) {
  return (
    <div className="hidden shrink-0 items-center gap-2 lg:flex">
      <div
        title={`${name} (${isAdmin ? "Municipal Admin" : "Citizen Account"})`}
        className="flex items-center gap-2 rounded-full bg-white/75 p-1 ring-1 ring-[rgba(180,35,60,0.16)] xl:pr-3"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#B4233C] to-[#E85D75] text-xs font-bold text-white ring-1 ring-[rgba(180,35,60,0.16)]">
          {initials(name)}
        </span>
        <div className="hidden leading-tight xl:block">
          <p className="max-w-28 truncate text-xs font-bold text-[#30151B]">{name}</p>
          <p className="flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold text-[#B4233C] uppercase">
            <ShieldCheck className="size-3 shrink-0" /> {isAdmin ? "Municipal Admin" : "Citizen"}
          </p>
        </div>
      </div>

      {email && (
        <form action={signOut}>
          <button
            type="submit"
            title="Sign out"
            className="grid size-9 place-items-center rounded-xl bg-[rgba(220,38,60,0.07)] text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)] transition hover:bg-[#FFF1F3] hover:text-[#B4233C]"
          >
            <LogOut className="size-4" />
          </button>
        </form>
      )}
    </div>
  );
}

export function AdminMobileDrawer({
  userName,
  userEmail,
  isDemo,
}: {
  userName: string;
  userEmail: string;
  isDemo: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);

  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-10 place-items-center rounded-xl bg-[rgba(220,38,60,0.07)] text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] transition hover:bg-[rgba(220,38,60,0.07)]"
        aria-label="Open admin menu"
      >
        <Menu className="size-5" />
      </button>

      {open && (
        <div className="fixed inset-0 z-[1100]" role="dialog" aria-modal="true" aria-label="Admin navigation">
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 animate-fade-in bg-white/90 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <div className="fixed top-0 right-0 bottom-0 flex h-dvh w-[min(22rem,88vw)] animate-slide-in flex-col bg-[#FFF1F3] text-[#30151B] shadow-2xl ring-1 ring-[rgba(180,35,60,0.16)]">
            <div className="tricolor h-[3px]" />
            <div className="flex items-center justify-between border-b border-[rgba(180,35,60,0.16)] px-5 py-4">
              <Logo inverted />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid size-9 place-items-center rounded-xl bg-[rgba(220,38,60,0.07)] text-[#30151B] hover:bg-[rgba(220,38,60,0.07)]"
                aria-label="Close menu"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mx-4 mt-4 flex items-center gap-3 rounded-2xl bg-[rgba(220,38,60,0.07)] p-3.5 ring-1 ring-[rgba(180,35,60,0.16)]">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#B4233C] to-[#E85D75] text-xs font-bold text-white shadow-[0_4px_14px_-2px_rgba(180,35,60,0.38)]">
                {initials(userName)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{userName}</p>
                <p className="truncate text-xs text-[#765B62]">{userEmail}</p>
                <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#B4233C] uppercase">
                  <ShieldCheck className="size-3" /> {isDemo ? "Demo Preview" : "BMC Control"}
                </span>
              </div>
            </div>

            <nav className="flex-1 space-y-1.5 px-3 py-5">
              {ADMIN_NAV.map((item) => {
                const active = isNavActive(pathname, item.href, item.exact);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition",
                      active
                        ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-[0_4px_16px_-4px_rgba(180,35,60,0.42)] ring-1 ring-inset ring-[rgba(180,35,60,0.16)]"
                        : "text-[#765B62] hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]",
                    )}
                  >
                    <Icon className="size-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="space-y-2 border-t border-[rgba(180,35,60,0.16)] p-4">
              <Link
                href="/"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[rgba(220,38,60,0.07)] text-sm font-semibold text-[#30151B] transition hover:bg-[rgba(220,38,60,0.07)]"
              >
                <ArrowLeft className="size-4" /> Back to Citizen Portal
              </Link>
              {!isDemo && (
                <form action={signOut}>
                  <button
                    type="submit"
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FFF1F3] text-sm font-semibold text-[#B4233C] ring-1 ring-[#B4233C]/28 transition hover:bg-[#F5C8D0]/60"
                  >
                    <LogOut className="size-4" /> Sign out
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
