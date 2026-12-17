import type { Metadata } from "next";
import { Suspense } from "react";
import { checkAdminAccess } from "@/lib/auth";
import { getAdminOfficers } from "@/lib/queries";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminOfficersClient } from "@/components/admin/admin-officers-client";

export const metadata: Metadata = {
  title: "Officer Management",
  description:
    "Manage Bhopal Municipal Corporation officers, department assignments, workload, and resolution performance.",
};

async function AdminOfficersLoader() {
  const access = await checkAdminAccess("/admin/officers");
  if (!access.allowed) {
    return <AdminAccessDenied email={access.user.email} />;
  }

  const data = await getAdminOfficers();
  return <AdminOfficersClient data={data} />;
}

export default function AdminOfficersPage() {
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
          <div className="skeleton h-72 rounded-3xl" />
        </div>
      }
    >
      <AdminOfficersLoader />
    </Suspense>
  );
}
