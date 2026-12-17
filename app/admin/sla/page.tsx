import type { Metadata } from "next";
import { Suspense } from "react";
import { checkAdminAccess } from "@/lib/auth";
import { getAdminSlaDashboard } from "@/lib/queries";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminSlaClient } from "@/components/admin/admin-sla-client";

export const metadata: Metadata = {
  title: "SLA & Escalations",
  description:
    "Configure Service Level Agreement deadlines, monitor overdue complaints, and audit automatic escalations across Bhopal Municipal Corporation.",
};

async function AdminSlaLoader({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await checkAdminAccess("/admin/sla");
  if (!access.allowed) {
    return <AdminAccessDenied email={access.user.email} />;
  }

  const sp = await searchParamsPromise;
  const department = typeof sp.department === "string" ? sp.department : "all";
  const priority = typeof sp.priority === "string" ? sp.priority : "all";
  const status = typeof sp.status === "string" ? sp.status : "all";
  const from = typeof sp.from === "string" ? sp.from : "";
  const to = typeof sp.to === "string" ? sp.to : "";

  const data = await getAdminSlaDashboard({
    departmentId: department,
    priority,
    status,
    from: from || null,
    to: to || null,
  });

  return (
    <AdminSlaClient
      data={data}
      initialFilters={{ department, priority, status, from, to }}
    />
  );
}

export default function AdminSlaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="skeleton h-32 rounded-3xl" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="skeleton h-24 rounded-3xl" />
            ))}
          </div>
          <div className="skeleton h-80 rounded-3xl" />
        </div>
      }
    >
      <AdminSlaLoader searchParamsPromise={searchParams} />
    </Suspense>
  );
}
