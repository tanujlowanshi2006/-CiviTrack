import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getUserNotifications } from "@/lib/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { NotificationsCenterClient } from "@/components/notifications/notifications-center-client";
import { PageTransition } from "@/components/ui/motion";

export const metadata: Metadata = {
  title: "Notifications",
  description: "Track status updates and municipal remarks on your Bhopal civic complaints.",
};

async function NotificationsLoader() {
  const session = await getSessionUser();

  if (isSupabaseConfigured && !session) {
    redirect("/login?next=/notifications");
  }

  const userId = session?.id ?? "00000000-0000-0000-0000-000000000001";
  const { notifications, usesDedicatedTable } = await getUserNotifications(userId, 50);

  return (
    <NotificationsCenterClient
      initialNotifications={notifications}
      usesDedicatedTable={usesDedicatedTable}
    />
  );
}

export default function NotificationsPage() {
  return (
    <PageTransition className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Suspense
        fallback={
          <div className="space-y-5">
            <div className="skeleton h-36 rounded-3xl" />
            <div className="skeleton h-32 rounded-3xl" />
            <div className="skeleton h-32 rounded-3xl" />
          </div>
        }
      >
        <NotificationsLoader />
      </Suspense>
    </PageTransition>
  );
}
