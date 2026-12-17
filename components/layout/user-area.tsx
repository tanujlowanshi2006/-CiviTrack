import { getSessionUser } from "@/lib/auth";
import { getUserNotifications } from "@/lib/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { UserMenu, MobileNav, type NavUser } from "./user-menu";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { ButtonLink } from "@/components/ui/button";
import { Plus } from "lucide-react";

export async function UserArea() {
  const session = await getSessionUser();
  const user: NavUser | null = session
    ? {
        name: session.profile?.full_name || session.email.split("@")[0],
        email: session.email,
        role: session.profile?.role ?? "citizen",
      }
    : null;

  const notifData =
    session || !isSupabaseConfigured
      ? await getUserNotifications(session?.id ?? "00000000-0000-0000-0000-000000000001", 20)
      : null;

  return (
    <>
      <span className="hidden md:inline-flex">
        <ButtonLink href="/issues/new" variant="accent" size="sm">
          <Plus className="size-4 transition-transform duration-300 group-hover/btn:rotate-90" />
          Report issue
        </ButtonLink>
      </span>
      {notifData && (
        <NotificationBell
          initialNotifications={notifData.notifications}
          usesDedicatedTable={notifData.usesDedicatedTable}
        />
      )}
      {user ? (
        <UserMenu user={user} />
      ) : (
        <span className="hidden xl:inline-flex">
          <ButtonLink href="/login" variant="secondary" size="sm">
            Sign in
          </ButtonLink>
        </span>
      )}
      <MobileNav user={user} />
    </>
  );
}
