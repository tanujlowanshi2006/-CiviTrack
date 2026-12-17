import Link from "next/link";
import { ArrowLeft, MapPinOff } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <span className="grid size-16 place-items-center rounded-3xl bg-[rgba(220,38,60,0.07)] text-[#B4233C] shadow-civic ring-1 ring-[rgba(180,35,60,0.18)]">
        <MapPinOff className="size-8" />
      </span>
      <h1 className="mt-6 font-display text-3xl font-bold text-[#30151B]">Page or docket not found</h1>
      <p className="mt-2 max-w-md text-sm text-[#765B62]">
        The civic report or page you requested does not exist or may have been withdrawn.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className={buttonClass("primary", "md")}>
          <ArrowLeft className="size-4" /> Back to CiviTrack home
        </Link>
        <Link href="/issues" className={buttonClass("secondary", "md")}>
          Browse Bhopal issues
        </Link>
      </div>
    </div>
  );
}
