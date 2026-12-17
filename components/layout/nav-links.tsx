"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/issues", label: "Browse issues" },
  { href: "/map", label: "City map" },
  { href: "/issues/new", label: "Report an issue" },
  { href: "/me", label: "My reports" },
  { href: "/admin", label: "Admin desk" },
];

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/issues") return pathname === "/issues" || /^\/issues\/(?!new)/.test(pathname);
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="hidden items-center gap-0.5 rounded-2xl bg-[rgba(220,38,60,0.07)] p-1 ring-1 ring-[rgba(180,35,60,0.14)] backdrop-blur-md xl:flex"
    >
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "relative whitespace-nowrap rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-colors",
              active ? "text-white" : "text-[#765B62] hover:text-[#30151B]",
            )}
          >
            {active && (
              <motion.span
                layoutId="civi-nav-pill"
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#B4233C] to-[#E85D75] shadow-[0_6px_16px_-6px_rgba(180,35,60,0.48)] ring-1 ring-inset ring-white/20"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
