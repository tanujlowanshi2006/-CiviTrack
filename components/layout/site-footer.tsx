import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export function SiteFooter() {
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-[rgba(180,35,60,0.16)] bg-[#FFF1F3]/90 text-[#765B62] backdrop-blur-md">
      <div className="bg-grid mask-fade-b pointer-events-none absolute inset-0 opacity-50" />
      <div className="pointer-events-none absolute -top-28 left-1/4 size-72 rounded-full bg-[#E85D75]/12 blur-3xl" />
      <div className="pointer-events-none absolute -top-28 right-1/4 size-72 rounded-full bg-[#F5C8D0]/35 blur-3xl" />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs text-sm leading-relaxed text-[#765B62]">
            A citizen-first platform for reporting and tracking civic issues across Bhopal&apos;s 85 wards.
          </p>
        </div>
        <FooterCol
          title="Citizens"
          links={[
            ["/issues/new", "Report an issue"],
            ["/issues", "Browse issues"],
            ["/me", "My reports"],
          ]}
        />
        <FooterCol
          title="Account"
          links={[
            ["/login", "Sign in"],
            ["/signup", "Create account"],
            ["/admin", "Municipal Admin Desk"],
            ["/forgot-password", "Reset password"],
          ]}
        />
        <div>
          <h3 className="text-xs font-bold tracking-[0.16em] text-[#7F1D2D] uppercase">Emergency</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>Police: <span className="font-mono font-semibold text-[#30151B]">112</span></li>
            <li>Fire: <span className="font-mono font-semibold text-[#30151B]">101</span></li>
            <li>Ambulance: <span className="font-mono font-semibold text-[#30151B]">108</span></li>
          </ul>
        </div>
      </div>
      <div className="relative border-t border-[rgba(180,35,60,0.12)]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-[#765B62] sm:flex-row sm:px-6 lg:px-8">
          <p>CiviTrack is an independent civic-tech project and not an official government website.</p>
          <div className="tricolor h-1 w-16 rounded-full" />
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="text-xs font-bold tracking-[0.16em] text-[#7F1D2D] uppercase">{title}</h3>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="transition hover:text-[#B4233C]">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
