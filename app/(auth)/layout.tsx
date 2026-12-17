import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { Bhopal3DCity } from "@/components/home/bhopal-3d-city";
import { PageTransition } from "@/components/ui/motion";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.04fr)_minmax(0,1fr)]">
      {/* ---------- 3D Smart-City Brand Panel (Desktop) ---------- */}
      <aside className="relative hidden overflow-hidden border-r border-[rgba(180,35,60,0.16)] bg-[#FFF1F3] text-[#30151B] lg:flex lg:flex-col">
        <div className="tricolor h-[3px]" />
        <Image
          src="/images/civictrack/hero/hero-video-poster.webp"
          alt="Illuminated cable-stayed bridge over water"
          fill
          priority
          sizes="52vw"
          className="pointer-events-none object-cover object-center opacity-14"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#FFF7F7]/86 via-[#FFF1F3]/78 to-[#F5C8D0]/48" />
        <div className="bg-grid mask-radial pointer-events-none absolute inset-0" />
        <div className="animate-pulse-glow pointer-events-none absolute -top-36 -right-36 size-[500px] rounded-full bg-[#E85D75]/18 blur-3xl" />
        <div className="animate-pulse-glow pointer-events-none absolute -bottom-44 -left-28 size-[440px] rounded-full bg-[#B4233C]/12 blur-3xl" />
        <div className="pointer-events-none absolute top-1/2 left-1/3 size-72 rounded-full bg-[#F5C8D0]/40 blur-3xl" />

        <div className="relative flex flex-1 flex-col justify-between p-10 xl:p-14">
          <div className="flex items-center justify-between">
            <Logo />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#30151B] ring-1 ring-[rgba(180,35,60,0.18)] transition hover:bg-white hover:text-[#B4233C]"
            >
              <ArrowLeft className="size-3.5" /> Home
            </Link>
          </div>

          <div className="my-8">
            <Bhopal3DCity compact />
          </div>

          <div className="space-y-5">
            <blockquote className="max-w-md font-display text-xl leading-snug font-semibold text-[#30151B] xl:text-2xl">
              &ldquo;Every Bhopal street report becomes a transparent digital docket tracked from ward pin to verified repair.&rdquo;
            </blockquote>
            <dl className="grid max-w-md grid-cols-3 gap-4 border-t border-[rgba(180,35,60,0.16)] pt-5">
              {[
                ["85", "Wards covered"],
                ["7", "BMC Wings"],
                ["24×7", "Live tracking"],
              ].map(([v, l]) => (
                <div key={l}>
                  <dt className="sr-only">{l}</dt>
                  <dd className="font-display text-2xl font-bold text-[#B4233C]">{v}</dd>
                  <dd className="text-xs text-[#765B62]">{l}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </aside>

      {/* ---------- Light Red Glassmorphic Form Side ---------- */}
      <main className="relative flex flex-col overflow-hidden bg-[#FFF7F7] text-[#30151B]">
        <div className="tricolor h-[3px] lg:hidden" />
        <div className="bg-grid mask-fade-b pointer-events-none absolute inset-x-0 top-0 h-80 opacity-45" />
        <div className="pointer-events-none absolute -top-28 right-0 size-72 rounded-full bg-[#E85D75]/14 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-0 size-72 rounded-full bg-[#F5C8D0]/35 blur-3xl" />
        <div className="relative flex items-center justify-between px-5 py-5 sm:px-8 lg:hidden">
          <Logo />
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-xl bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#30151B] ring-1 ring-[rgba(180,35,60,0.18)] transition hover:bg-[#FFF1F3]"
          >
            <ArrowLeft className="size-3.5" /> Home
          </Link>
        </div>
        <div className="relative flex flex-1 items-center justify-center px-4 pt-2 pb-12 sm:px-8 lg:py-12">
          <PageTransition className="glass-civic w-full max-w-[460px] rounded-3xl p-6 sm:p-8">
            {children}
          </PageTransition>
        </div>
      </main>
    </div>
  );
}
