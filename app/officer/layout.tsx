import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Briefcase } from "lucide-react";
import { Logo } from "@/components/ui/logo";

export const metadata: Metadata = {
  title: {
    default: "Officer Workspace",
    template: "%s · BMC Officer · CiviTrack",
  },
  description:
    "Bhopal Municipal Corporation field officer workspace for assigned citizen complaints.",
};

export default function OfficerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#FFF7F7] text-[#30151B]">
      <header className="sticky top-0 z-[1000] border-b border-[rgba(180,35,60,0.16)] bg-white/86 text-[#30151B] shadow-[0_10px_28px_-14px_rgba(127,29,45,0.14)] backdrop-blur-xl">
        <div className="tricolor h-[3px]" />
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="hidden h-5 w-px bg-[rgba(180,35,60,0.18)] sm:inline-block" />
            <span className="hidden items-center gap-1.5 rounded-lg bg-[rgba(220,38,60,0.07)] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#B4233C] uppercase ring-1 ring-[rgba(180,35,60,0.16)] sm:inline-flex">
              <Briefcase className="size-3.5" /> Field Officer Portal
            </span>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 px-3.5 py-2 text-xs font-semibold text-[#30151B] ring-1 ring-[rgba(180,35,60,0.18)] transition hover:bg-[#FFF1F3] hover:ring-[#B4233C]/35"
          >
            <ArrowLeft className="size-3.5 text-[#765B62]" /> Citizen Portal
          </Link>
        </div>
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
}
