import type { Metadata } from "next";
import { Suspense } from "react";
import { checkAdminAccess } from "@/lib/auth";
import { getAdminOfficers, getCategories, getDepartments, getIssues, getIssueStats } from "@/lib/queries";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminDashboardClient } from "@/components/admin/admin-dashboard-client";

export const metadata: Metadata = {
  title: "Manage Citizen Complaints",
  description: "Filter, assign BMC departments, update priority and resolve Bhopal civic complaints.",
};

async function AdminComplaintsLoader({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    priority?: string;
    category?: string;
    department?: string;
    ward?: string;
    q?: string;
  }>;
}) {
  const [access, sp] = await Promise.all([checkAdminAccess("/admin/issues"), searchParams]);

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
      defaultTab="complaints"
      initialFilters={{
        status: sp.status,
        priority: sp.priority,
        category: sp.category,
        departmentId: sp.department,
        ward: sp.ward,
        q: sp.q,
      }}
    />
  );
}

export default function AdminIssuesPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    priority?: string;
    category?: string;
    department?: string;
    ward?: string;
    q?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="skeleton h-20 rounded-3xl" />
          <div className="skeleton h-32 rounded-3xl" />
          <div className="skeleton h-96 rounded-3xl" />
        </div>
      }
    >
      <AdminComplaintsLoader searchParams={searchParams} />
    </Suspense>
  );
}
