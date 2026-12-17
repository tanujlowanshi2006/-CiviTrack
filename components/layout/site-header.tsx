import { Suspense } from "react";
import { Logo } from "@/components/ui/logo";
import { NavLinks } from "./nav-links";
import { UserArea } from "./user-area";
import { ScrollProgressBar, StickyHeaderSurface } from "./header-scroll-chrome";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-[1000]">
      <ScrollProgressBar />
      <StickyHeaderSurface>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
          <div className="min-w-0 shrink-0">
            <Logo inverted />
          </div>
          <Suspense fallback={<div className="hidden h-9 w-96 xl:block" />}>
            <NavLinks />
          </Suspense>
          <div className="flex shrink-0 items-center gap-2">
            <Suspense fallback={<div className="skeleton h-10 w-10 rounded-xl sm:w-32" />}>
              <UserArea />
            </Suspense>
          </div>
        </div>
      </StickyHeaderSurface>
      {!isSupabaseConfigured && (
        <div className="border-b border-[rgba(180,35,60,0.16)] bg-[#FFF1F3]/95 px-3 py-1.5 text-center text-[11.5px] leading-snug text-[#765B62] backdrop-blur-md sm:px-4 sm:py-2 sm:text-[12.5px]">
          <strong className="font-semibold text-[#B4233C]">Interactive Smart-City Preview:</strong>{" "}
          <span className="hidden sm:inline">
            Explore live 3D views, Bhopal maps, reporting and admin analytics.{" "}
          </span>
          Add Supabase keys to{" "}
          <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#30151B] ring-1 ring-[rgba(180,35,60,0.18)]">
            .env.local
          </code>{" "}
          for live persistence.
        </div>
      )}
    </header>
  );
}
