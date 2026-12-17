"use client";

import dynamic from "next/dynamic";
import { LoaderCircle } from "lucide-react";
import type { IssueWithRelations } from "@/lib/types";

const IssuesMapInner = dynamic(() => import("./issues-map-inner"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-[#FFF1F3] text-sm font-medium text-[#765B62]">
      <span className="inline-flex items-center gap-2">
        <LoaderCircle className="size-4 animate-spin text-[#B4233C]" /> Loading Bhopal civic map…
      </span>
    </div>
  ),
});

export function IssuesMap(props: {
  issues: IssueWithRelations[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  center?: [number, number];
  zoom?: number;
  interactive?: boolean;
}) {
  return <IssuesMapInner {...props} />;
}
