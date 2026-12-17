import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { getCategories, getDepartments } from "@/lib/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ReportIssueForm } from "@/components/issues/report-issue-form";
import { PageTransition } from "@/components/ui/motion";

export const metadata: Metadata = {
  title: "Report a civic issue",
  description:
    "Pin a pothole, garbage dump, dark street light or water leak on the Bhopal map and submit a tracked civic report.",
};

async function ReportFormLoader() {
  const [user, categories, departments] = await Promise.all([
    getSessionUser(),
    getCategories(),
    getDepartments(),
  ]);

  if (isSupabaseConfigured && !user) {
    redirect("/login?next=/issues/new");
  }

  return (
    <ReportIssueForm
      categories={categories}
      departments={departments}
      isSignedIn={Boolean(user)}
      isSupabaseReady={isSupabaseConfigured}
    />
  );
}

export default function NewIssuePage() {
  return (
    <PageTransition>
      {/* Smart-city Hero Header */}
      <div className="relative overflow-hidden border-b border-[rgba(180,35,60,0.16)] bg-[#FFF7F7] text-[#30151B]">
        <div className="bg-grid-dark mask-fade-b pointer-events-none absolute inset-0 opacity-75" />
        <div className="pointer-events-none absolute -top-24 right-1/4 size-80 rounded-full bg-electric-500/25 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-2.5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[rgba(220,38,60,0.07)] px-3.5 py-1 text-xs font-semibold text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]">
              <Sparkles className="size-3.5 text-[#B4233C]" /> Citizen Grievance Filing · Bhopal Smart Wards
            </span>
            <h1 className="font-display text-3xl font-extrabold text-[#30151B] sm:text-4xl">
              Report a civic issue in your ward
            </h1>
            <p className="text-sm leading-relaxed text-[#30151B] sm:text-base">
              Pin the exact street location on the Bhopal map, attach photo evidence, and receive an auditable docket routed automatically to the responsible BMC department.
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Suspense
          fallback={
            <div className="grid gap-8 lg:grid-cols-[1.55fr_1fr]">
              <div className="skeleton h-[44rem] rounded-3xl" />
              <div className="skeleton h-96 rounded-3xl" />
            </div>
          }
        >
          <ReportFormLoader />
        </Suspense>
      </div>
    </PageTransition>
  );
}
