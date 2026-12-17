import type { Metadata } from "next";
import { Suspense } from "react";
import { checkAdminAccess } from "@/lib/auth";
import { getAdminWardTracking } from "@/lib/queries";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminWardsClient } from "@/components/admin/admin-wards-client";

export const metadata: Metadata = {
  title: "Ward-wise Tracking",
  description:
    "Interactive Bhopal ward-wise complaint tracking, priority hotspots, and locality breakdown for municipal administrators.",
};

async function AdminWardsLoader() {
  const access = await checkAdminAccess("/admin/wards");
  if (!access.allowed) {
    return <AdminAccessDenied email={access.user.email} />;
  }

  const data = await getAdminWardTracking();
  return <AdminWardsClient data={data} />;
}

export default function AdminWardsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="skeleton h-32 rounded-3xl" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="skeleton h-24 rounded-2xl" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="skeleton h-[32rem] rounded-3xl lg:col-span-7" />
            <div className="skeleton h-[32rem] rounded-3xl lg:col-span-5" />
          </div>
        </div>
      }
    >
      <AdminWardsLoader />
    </Suspense>
  );
}
