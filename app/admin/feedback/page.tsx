import type { Metadata } from "next";
import { Suspense } from "react";
import { checkAdminAccess } from "@/lib/auth";
import { getAdminFeedback } from "@/lib/queries";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminFeedbackClient } from "@/components/admin/admin-feedback-client";

export const metadata: Metadata = {
  title: "Citizen Feedback",
  description:
    "Review post-resolution citizen satisfaction ratings and comments across Bhopal Municipal Corporation departments.",
};

async function AdminFeedbackLoader({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await checkAdminAccess("/admin/feedback");
  if (!access.allowed) {
    return <AdminAccessDenied email={access.user.email} />;
  }

  const sp = await searchParamsPromise;
  const department = typeof sp.department === "string" ? sp.department : "all";
  const rating = typeof sp.rating === "string" ? sp.rating : "all";
  const from = typeof sp.from === "string" ? sp.from : "";
  const to = typeof sp.to === "string" ? sp.to : "";
  const page = typeof sp.page === "string" && /^\d+$/.test(sp.page) ? Number(sp.page) : 1;

  const data = await getAdminFeedback({
    departmentId: department,
    rating,
    from: from || null,
    to: to || null,
    page,
    pageSize: 12,
  });

  return (
    <AdminFeedbackClient
      data={data}
      initialFilters={{ department, rating, from, to }}
    />
  );
}

export default function AdminFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="skeleton h-32 rounded-3xl" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="skeleton h-24 rounded-3xl" />
            ))}
          </div>
          <div className="skeleton h-80 rounded-3xl" />
        </div>
      }
    >
      <AdminFeedbackLoader searchParamsPromise={searchParams} />
    </Suspense>
  );
}
