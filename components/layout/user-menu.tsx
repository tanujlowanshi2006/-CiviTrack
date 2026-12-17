"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Briefcase, ChevronDown, LayoutDashboard, LogOut, Menu, Plus, ShieldCheck, X } from "lucide-react";
import { signOut } from "@/lib/actions/auth";
import { cn, initials } from "@/lib/utils";
import { NAV_ITEMS, isActive } from "./nav-links";
import { Logo } from "@/components/ui/logo";
import { buttonClass } from "@/components/ui/button";

export interface NavUser {
  name: string;
  email: string;
  role: "citizen" | "officer" | "admin";
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#B4233C] to-[#E85D75] text-xs font-bold text-white ring-2 ring-[rgba(180,35,60,0.16)]",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function UserMenu({ user }: { user: NavUser }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative hidden xl:block">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full bg-white/75 py-1 pr-2.5 pl-1 ring-1 ring-[rgba(180,35,60,0.16)] transition hover:bg-[#FFF1F3] hover:ring-cyber-400/40"
      >
        <Avatar name={user.name} />
        <span className="max-w-32 truncate text-sm font-semibold text-[#30151B]">{user.name.split(" ")[0]}</span>
        <ChevronDown className={cn("size-4 text-[#765B62] transition-transform duration-200", open && "rotate-180")} />
      </button>

      {open && (
        <div
          role="menu"
          className="glass-civic absolute right-0 mt-2 w-72 origin-top-right animate-scale-in overflow-hidden rounded-2xl"
        >
          <div className="flex items-center gap-3 border-b border-[rgba(180,35,60,0.16)] bg-[#FFF1F3] p-4">
            <Avatar name={user.name} className="size-11" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#30151B]">{user.name}</p>
              <p className="truncate text-xs text-[#765B62]">{user.email}</p>
              {user.role === "admin" && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#B4233C] px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                  <ShieldCheck className="size-3" /> Admin
                </span>
              )}
              {user.role === "officer" && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-electric-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                  <Briefcase className="size-3" /> Officer
                </span>
              )}
            </div>
          </div>
          <div className="p-1.5">
            {user.role === "admin" && (
              <MenuLink href="/admin" icon={ShieldCheck} onClick={() => setOpen(false)}>
                Admin control room
              </MenuLink>
            )}
            {user.role === "officer" && (
              <MenuLink href="/officer" icon={Briefcase} onClick={() => setOpen(false)}>
                Officer workspace
              </MenuLink>
            )}
            <MenuLink href="/me" icon={LayoutDashboard} onClick={() => setOpen(false)}>
              My dashboard
            </MenuLink>
            <MenuLink href="/notifications" icon={Bell} onClick={() => setOpen(false)}>
              Notifications
            </MenuLink>
            <MenuLink href="/issues/new" icon={Plus} onClick={() => setOpen(false)}>
              Report an issue
            </MenuLink>
            <form action={signOut}>
              <button
                type="submit"
                role="menuitem"
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#B4233C] transition hover:bg-[#FFF1F3] hover:text-[#B4233C]"
              >
                <LogOut className="size-4" /> Sign out
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({
  href,
  icon: Icon,
  children,
  onClick,
}: {
  href: string;
  icon: typeof Plus;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onClick}
      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#765B62] transition hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]"
    >
      <Icon className="size-4 text-cyber-400/80" /> {children}
    </Link>
  );
}

export function MobileNav({ user }: { user: NavUser | null }) {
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
    <div className="xl:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-11 place-items-center rounded-xl bg-white/75 text-[#30151B] shadow-sm ring-1 ring-[rgba(180,35,60,0.16)] transition hover:bg-[#FFF1F3] hover:ring-cyber-400/40"
        aria-label="Open menu"
        aria-expanded={open}
      >
        <Menu className="size-5" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[1500]" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <button
              type="button"
              aria-label="Close menu"
              className="fixed inset-0 animate-fade-in bg-[#30151B]/35 backdrop-blur-sm"
              onClick={() => setOpen(false)}
            />
            <div className="fixed inset-y-0 right-0 flex h-dvh w-[min(21.5rem,90vw)] animate-slide-in flex-col bg-[#FFF1F3] text-[#30151B] shadow-2xl ring-1 ring-[rgba(180,35,60,0.16)]">
              <div className="tricolor h-[3px] shrink-0" />
              <div className="flex shrink-0 items-center justify-between border-b border-[rgba(180,35,60,0.16)] bg-[#FFF1F3] px-4 py-3.5 backdrop-blur-md">
                <Logo inverted />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="grid size-10 place-items-center rounded-xl text-[#765B62] transition hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]"
                  aria-label="Close menu"
                >
                  <X className="size-5" />
                </button>
              </div>

              {user && (
                <div className="glass-civic-subtle mx-4 mt-3.5 flex shrink-0 items-center gap-3 rounded-2xl p-3">
                  <Avatar name={user.name} className="size-10" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#30151B]">{user.name}</p>
                    <p className="truncate text-xs text-[#765B62]">{user.email}</p>
                  </div>
                </div>
              )}

              <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Mobile">
                {NAV_ITEMS.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-4 py-3 text-[15px] font-semibold transition",
                        active
                          ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-[0_4px_16px_-4px_rgba(180,35,60,0.38)] ring-1 ring-[rgba(180,35,60,0.16)]"
                          : "text-[#765B62] hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]",
                      )}
                    >
                      {item.label}
                      {active && <span className="size-2 rounded-full bg-white" />}
                    </Link>
                  );
                })}
                {user && (
                  <Link
                    href="/notifications"
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center justify-between rounded-xl px-4 py-3 text-[15px] font-semibold transition",
                      isActive(pathname, "/notifications")
                        ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-[0_4px_16px_-4px_rgba(180,35,60,0.38)] ring-1 ring-[rgba(180,35,60,0.16)]"
                        : "text-[#765B62] hover:bg-[rgba(220,38,60,0.07)] hover:text-[#30151B]",
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Bell className="size-4" /> Notifications
                    </span>
                    {isActive(pathname, "/notifications") && (
                      <span className="size-2 rounded-full bg-white" />
                    )}
                  </Link>
                )}
              </nav>

              <div className="shrink-0 space-y-2 border-t border-[rgba(180,35,60,0.16)] bg-[#FFF7F7] p-4 backdrop-blur-md">
                <Link
                  href="/issues/new"
                  onClick={() => setOpen(false)}
                  className={buttonClass("accent", "md", "w-full")}
                >
                  <Plus className="size-4" /> Report an issue
                </Link>
                {user ? (
                  <form action={signOut}>
                    <button type="submit" className={buttonClass("danger", "md", "w-full")}>
                      <LogOut className="size-4" /> Sign out
                    </button>
                  </form>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/login"
                      onClick={() => setOpen(false)}
                      className={buttonClass("secondary", "md")}
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/signup"
                      onClick={() => setOpen(false)}
                      className={buttonClass("primary", "md")}
                    >
                      Sign up
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
