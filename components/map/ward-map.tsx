"use client";

import dynamic from "next/dynamic";
import { LoaderCircle } from "lucide-react";
import type { WardMapInnerProps } from "./ward-map-inner";

const WardMapInner = dynamic(() => import("./ward-map-inner"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-[#FFF1F3] text-sm font-medium text-[#765B62]">
      <span className="inline-flex items-center gap-2">
        <LoaderCircle className="size-4 animate-spin text-[#B4233C]" /> Loading Bhopal ward map…
      </span>
    </div>
  ),
});

export function WardMap(props: WardMapInnerProps) {
  return <WardMapInner {...props} />;
}
