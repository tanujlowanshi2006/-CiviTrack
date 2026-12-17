import { Suspense } from "react";
import { checkOfficerAccess } from "@/lib/auth";
import { getOfficerAssignedIssues, getSlaRules } from "@/lib/queries";
import { OfficerAccessDenied } from "@/components/officer/officer-access-denied";
import { OfficerDashboardClient } from "@/components/officer/officer-dashboard-client";

async function OfficerWorkspaceLoader() {
  const access = await checkOfficerAccess("/officer");
  if (!access.allowed) {
    return <OfficerAccessDenied email={access.user.email} reason={access.reason} />;
  }

  if (access.isDemo) {
    const { rules } = await getSlaRules();
    return (
      <OfficerDashboardClient
        officerName="Demo Field Officer"
        designation="Assistant Engineer"
        departmentName="Roads & PWD"
        initialIssues={[]}
        slaRules={rules}
        migrationPending={false}
      />
    );
  }

  const [{ issues, migrationPending }, { rules }] = await Promise.all([
    getOfficerAssignedIssues(access.user.id),
    getSlaRules(),
  ]);
  const name = access.user.profile?.full_name || access.user.email.split("@")[0] || "Field Officer";

  return (
    <OfficerDashboardClient
      officerName={name}
      designation={access.officer.designation}
      departmentName={access.officer.department_name ?? "BMC Department"}
      initialIssues={issues}
      slaRules={rules}
      migrationPending={migrationPending}
    />
  );
}

export default function OfficerPage() {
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
      <OfficerWorkspaceLoader />
    </Suspense>
  );
}
