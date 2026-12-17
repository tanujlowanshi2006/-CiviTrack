import type { Metadata } from "next";
import { Suspense } from "react";
import { Compass } from "lucide-react";
import { getCategories, getIssues } from "@/lib/queries";
import { MapExplorer } from "@/components/map/map-explorer";
import { PageTransition } from "@/components/ui/motion";

export const metadata: Metadata = {
  title: "Bhopal Civic Map",
  description: "Interactive map of reported civic issues across Bhopal wards, colour-coded by resolution status.",
};

async function MapData() {
  const [categories, { issues }] = await Promise.all([getCategories(), getIssues({ limit: 200 })]);
  return <MapExplorer issues={issues} categories={categories} />;
}

export default function CityMapPage() {
  return (
    <PageTransition>
      <div className="relative overflow-hidden border-b border-[rgba(180,35,60,0.16)] bg-[#FFF7F7] text-[#30151B]">
        <div className="bg-grid-dark mask-fade-b pointer-events-none absolute inset-0 opacity-75" />
        <div className="pointer-events-none absolute -top-24 right-1/3 size-80 rounded-full bg-electric-500/20 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.07)] px-3 py-1 text-xs font-semibold text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]">
            <Compass className="size-3.5" /> Geospatial Telemetry · Bhopal Wards 1–85
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-[#30151B] sm:text-4xl">Live Bhopal civic map</h1>
          <p className="mt-1 text-sm text-[#30151B]">
            Select any pin or sidebar docket to inspect street coordinates, upvotes, and live department resolution status.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
        <Suspense fallback={<div className="skeleton h-[42rem] rounded-3xl" />}>
          <MapData />
        </Suspense>
      </div>
    </PageTransition>
  );
}
