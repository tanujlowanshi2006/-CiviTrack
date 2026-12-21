import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  evaluateSupabaseConfig,
  getUnconfiguredActionMessage,
  SERVICE_UNAVAILABLE_MESSAGE,
} from "../lib/supabase/config.ts";

test("1. Development without Supabase config preserves intentional demo mode", () => {
  const state = evaluateSupabaseConfig({
    NODE_ENV: "development",
    NEXT_PUBLIC_SUPABASE_URL: "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
  });
  assert.deepEqual(state, {
    configured: false,
    isProduction: false,
    demoModeAllowed: true,
    failClosed: false,
  });
});

test("2. Production without Supabase config disables demo mode and fails closed", () => {
  const cases = [
    { NODE_ENV: "production" },
    { NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "" },
    { NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://your-project-ref.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "abc" },
    { NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "" },
    { NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-value" },
  ];

  for (const env of cases) {
    const state = evaluateSupabaseConfig(env);
    assert.deepEqual(state, {
      configured: false,
      isProduction: true,
      demoModeAllowed: false,
      failClosed: true,
    });
  }
});

test("3. Missing Supabase config in production returns generic service-unavailable message without exposing env names", () => {
  const prodMsg = getUnconfiguredActionMessage(
    "Add NEXT_PUBLIC_SUPABASE_URL to .env.local",
    { NODE_ENV: "production" },
  );
  assert.equal(prodMsg, SERVICE_UNAVAILABLE_MESSAGE);
  assert.doesNotMatch(prodMsg, /\.env|NEXT_PUBLIC_|SUPABASE|dev server/i);

  const devMsg = getUnconfiguredActionMessage(
    "Add NEXT_PUBLIC_SUPABASE_URL to .env.local",
    { NODE_ENV: "development" },
  );
  assert.equal(devMsg, "Add NEXT_PUBLIC_SUPABASE_URL to .env.local");
});

test("4. Configured Supabase environment uses normal authentication flow in both production and development", () => {
  for (const nodeEnv of ["production", "development"]) {
    const state = evaluateSupabaseConfig({
      NODE_ENV: nodeEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://example-project.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "example-publishable-key",
    });
    assert.equal(state.configured, true);
    assert.equal(state.demoModeAllowed, false);
    assert.equal(state.failClosed, false);
  }
});

test("5. Auth guards, proxy, and privileged Server Actions gate demo mode on isDemoModeAllowed and fail closed", () => {
  const guardedFiles = [
    "lib/auth.ts",
    "lib/supabase/proxy.ts",
    "lib/actions/admin.ts",
    "lib/actions/officer.ts",
    "lib/actions/notifications.ts",
    "components/admin/admin-shell.tsx",
    "components/layout/site-header.tsx",
    "components/layout/user-area.tsx",
  ];

  for (const file of guardedFiles) {
    const src = fs.readFileSync(path.resolve(file), "utf8");
    assert.match(src, /isDemoModeAllowed/, `${file} must gate demo mode behind isDemoModeAllowed`);
  }

  const authSrc = fs.readFileSync(path.resolve("lib/auth.ts"), "utf8");
  assert.match(authSrc, /redirect\("\/login\?error=service_unavailable"\)/, "lib/auth.ts must fail closed in production");

  const proxySrc = fs.readFileSync(path.resolve("lib/supabase/proxy.ts"), "utf8");
  assert.match(proxySrc, /service_unavailable/, "proxy.ts must fail closed for protected routes in production");
});
