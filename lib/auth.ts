import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isDemoModeAllowed, isSupabaseConfigured } from "@/lib/supabase/config";
import type { Profile } from "@/lib/types";

export interface SessionUser {
  id: string;
  email: string;
  profile: Profile | null;
}

/**
 * Data Access Layer: returns the signed-in user (or null).
 * Deduplicated per request with React cache(). Reads cookies, so callers
 * must render inside a <Suspense> boundary (cacheComponents is enabled).
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_url, role, created_at")
    .eq("id", user.id)
    .maybeSingle();

  return { id: user.id, email: user.email ?? "", profile: (profile as Profile | null) ?? null };
});

/** Like getSessionUser but redirects to /login when signed out. */
export async function requireUser(next = "/me"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export type AdminAccessResult =
  | { allowed: true; isDemo: true; user: null }
  | { allowed: true; isDemo: false; user: SessionUser }
  | { allowed: false; isDemo: false; user: SessionUser };

/**
 * Checks admin access for /admin routes:
 * - When Supabase is not configured yet, allows interactive demo access.
 * - When Supabase is configured, redirects unauthenticated users to /login?next=/admin,
 *   and returns allowed: false for signed-in citizens so we can render an explanation screen.
 */
export async function checkAdminAccess(next = "/admin"): Promise<AdminAccessResult> {
  if (!isSupabaseConfigured) {
    if (isDemoModeAllowed) {
      return { allowed: true, isDemo: true, user: null };
    }
    redirect("/login?error=service_unavailable");
  }
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  if (user.profile?.role !== "admin") {
    return { allowed: false, isDemo: false, user };
  }
  return { allowed: true, isDemo: false, user };
}

export type OfficerAccessResult =
  | { allowed: true; isDemo: true; user: null; officer: null }
  | {
      allowed: true;
      isDemo: false;
      user: SessionUser;
      officer: {
        user_id: string;
        department_id: number;
        designation: string;
        is_active: boolean;
        department_name: string | null;
      };
    }
  | { allowed: false; isDemo: false; user: SessionUser; reason: "not_officer" | "inactive" | "migration_pending" };

/**
 * Checks active officer access for /officer routes:
 * - Redirects logged-out visitors to /login?next=/officer.
 * - Requires `profiles.role === 'officer'` AND an active row in `public.officers`.
 */
export async function checkOfficerAccess(next = "/officer"): Promise<OfficerAccessResult> {
  if (!isSupabaseConfigured) {
    if (isDemoModeAllowed) {
      return { allowed: true, isDemo: true, user: null, officer: null };
    }
    redirect("/login?error=service_unavailable");
  }
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  if (user.profile?.role !== "officer") {
    return { allowed: false, isDemo: false, user, reason: "not_officer" };
  }

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("officers")
    .select("user_id, department_id, designation, is_active, department:departments(name)")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    if (error.message.includes("officers") && error.message.includes("schema cache")) {
      return { allowed: false, isDemo: false, user, reason: "migration_pending" };
    }
    return { allowed: false, isDemo: false, user, reason: "not_officer" };
  }

  if (!row) {
    return { allowed: false, isDemo: false, user, reason: "not_officer" };
  }

  const typed = row as unknown as {
    user_id: string;
    department_id: number;
    designation: string;
    is_active: boolean;
    department: { name: string } | null;
  };

  if (!typed.is_active) {
    return { allowed: false, isDemo: false, user, reason: "inactive" };
  }

  return {
    allowed: true,
    isDemo: false,
    user,
    officer: {
      user_id: typed.user_id,
      department_id: typed.department_id,
      designation: typed.designation,
      is_active: typed.is_active,
      department_name: typed.department?.name ?? null,
    },
  };
}
