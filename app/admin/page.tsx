import { Suspense } from "react";
import { checkAdminAccess } from "@/lib/auth";
import { getAdminOfficers, getCategories, getDepartments, getIssues, getIssueStats } from "@/lib/queries";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminDashboardClient } from "@/components/admin/admin-dashboard-client";

async function AdminOverviewLoader() {
  const access = await checkAdminAccess("/admin");
  if (!access.allowed) {
    return <AdminAccessDenied email={access.user.email} />;
  }

  const [categories, departments, stats, { issues, isDemo }, officersData] = await Promise.all([
    getCategories(),
    getDepartments(),
    getIssueStats(),
    getIssues({ limit: 300, signPhotos: true }),
    getAdminOfficers(),
  ]);

  return (
    <AdminDashboardClient
      initialIssues={issues}
      categories={categories}
      departments={departments}
      officers={officersData.officers}
      avgResolutionDays={stats.avg_resolution_days}
      isDemo={isDemo}
      defaultTab="overview"
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="skeleton h-20 rounded-3xl" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="skeleton h-28 rounded-3xl" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="skeleton h-80 rounded-3xl" />
            <div className="skeleton h-80 rounded-3xl" />
          </div>
        </div>
      }
    >
      <AdminOverviewLoader />
    </Suspense>
  );
}
