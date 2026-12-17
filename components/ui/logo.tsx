import Link from "next/link";
import { cn } from "@/lib/utils";

/** CiviTrack mark: smart-city rounded prism with gradient beacon pin & verified check. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9 shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id="civiBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7F1D2D" />
          <stop offset="100%" stopColor="#B4233C" />
        </linearGradient>
        <linearGradient id="civiPin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FFF1F3" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#civiBg)" />
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="11.25" fill="none" stroke="#F5C8D0" strokeOpacity="0.45" />
      <path
        d="M20 7.8c-5.35 0-9.6 4.15-9.6 9.28 0 6.7 8.1 13.45 9.03 14.2a.9.9 0 0 0 1.14 0c.93-.75 9.03-7.5 9.03-14.2 0-5.13-4.25-9.28-9.6-9.28Z"
        fill="url(#civiPin)"
      />
      <path
        d="m15.8 17.4 2.8 2.8 5.6-5.7"
        fill="none"
        stroke="#B4233C"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="12" y="34" width="16" height="1.8" rx="0.9" fill="#F5C8D0" opacity="0.9" />
    </svg>
  );
}

export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  void inverted;
  return (
    <Link href="/" className={cn("group flex items-center gap-2.5", className)} aria-label="CiviTrack home">
      <LogoMark className="shadow-sm transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[19px] font-bold tracking-tight text-[#30151B]">
          Civi<span className="text-[#B4233C]">Track</span>
        </span>
        <span className="mt-0.5 text-[10px] font-semibold tracking-[0.18em] text-[#765B62] uppercase">
          Bhopal · Smart Civic
        </span>
      </span>
    </Link>
  );
}
