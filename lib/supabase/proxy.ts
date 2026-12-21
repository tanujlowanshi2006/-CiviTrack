import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isProtectedIssueDetailPath } from "@/lib/issue-access";
import { isDemoModeAllowed, isSupabaseConfigured } from "./config";

const PROTECTED_PREFIXES = ["/issues/new", "/me", "/admin", "/officer", "/notifications"];

/**
 * Refreshes the Supabase auth session on every request and redirects
 * anonymous users away from protected pages. Admin role checks happen
 * in the /admin layout (and are enforced by RLS in the database).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const path = request.nextUrl.pathname;
  const requiresAuth =
    PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`)) ||
    isProtectedIssueDetailPath(path);

  if (!isSupabaseConfigured) {
    if (isDemoModeAllowed) {
      return response; // Local development preview mode
    }
    // Fail closed in production when Supabase configuration is missing
    if (requiresAuth) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("error", "service_unavailable");
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && requiresAuth) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", path);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}
