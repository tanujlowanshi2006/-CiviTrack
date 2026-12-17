-- =====================================================================
-- CiviTrack: Fix IDOR Vulnerability on Complaints & Related Tables
-- Migration 0007 — DO NOT auto-execute; review and run manually in
-- Supabase Dashboard -> SQL Editor (as the `postgres` role) AFTER:
--   1. 0001_schema.sql
--   2. 0002_lookup_data.sql
--   3. 0003_notifications.sql
--   4. 0004_department_officers.sql
-- (Compatible with 0005_complaint_feedback.sql and 0006_sla_escalation.sql
-- in any order after 0004.)
--
-- Security Problem Fixed:
--   Migration 0001 created permissive `using (true)` SELECT policies on:
--     - public.issues ("Issues are public")
--     - public.status_history ("History is public")
--     - public.comments ("Comments are public")
--     - public.upvotes ("Upvotes are public")
--   and overly broad INSERT policies on:
--     - public.comments ("Logged-in users comment")
--     - public.upvotes ("Logged-in users upvote")
--   plus granted SELECT on all four tables to `anon`.
--
-- Hardened Access Policy Enforced at Database Layer:
--   - Unauthenticated (`anon`) and `PUBLIC`: ZERO row access to issues,
--     status_history, comments, or upvotes. `anon` retains read-only
--     access ONLY to lookup tables (departments, categories) and
--     aggregate-only `issue_stats` counts.
--   - Citizen: can SELECT/comment/upvote ONLY complaints they reported
--     (`reporter_id = auth.uid()`).
--   - Active Officer (`public.is_officer()` checks BOTH `profiles.role = 'officer'`
--     AND `officers.is_active = true`): can SELECT/comment/upvote ONLY
--     complaints currently assigned to them (`assigned_officer_id = auth.uid()`),
--     plus any complaint they personally filed (`reporter_id = auth.uid()`).
--   - Deactivated Officer (`officers.is_active = false`): denied assigned access.
--   - Admin (`public.is_admin()`): retains full authorized access.
--
-- Preserved Existing Policies (NOT modified):
--   - public.issues:
--       * "Logged-in users report"          (INSERT, authenticated)
--       * "Reporter edits while new"        (UPDATE, authenticated)
--       * "Admins update issues"            (UPDATE, authenticated)
--       * "Officers update assigned issues" (UPDATE, authenticated, from 0004)
--       * "Reporter deletes while new"      (DELETE, authenticated)
--       * "Admins delete issues"            (DELETE, authenticated)
--   - public.comments:
--       * "Authors delete comments"         (DELETE, authenticated)
--   - public.upvotes:
--       * "Users remove own upvote"         (DELETE, authenticated)
--   - Already verified private tables (no changes required):
--       * public.complaint_feedback (0005): owner or admin only
--       * public.notifications (0003): recipient (`user_id = auth.uid()`) only
--       * public.officers (0004): self or admin only
--       * public.sla_escalations / sla_job_runs (0006): admin only
--       * storage.objects (`issue-photos`, 0001 + 0004): private bucket,
--         owner / admin / currently assigned active officer only
-- =====================================================================

-- Defensive: ensure RLS remains enabled on all target tables
alter table public.issues         enable row level security;
alter table public.status_history enable row level security;
alter table public.comments       enable row level security;
alter table public.upvotes        enable row level security;

-- ---------------------------------------------------------------------
-- 1. Centralized Complaint Access Helper (used by child-table RLS)
--    SECURITY DEFINER (must be owned by `postgres` in Supabase) so
--    child-table RLS policies can check `public.issues` cleanly without
--    recursive policy overhead. Returns `false` both when a UUID does
--    not exist and when the caller is unauthorized (no existence oracle).
-- ---------------------------------------------------------------------
create or replace function public.can_access_issue(p_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.issues i
      where i.id = p_issue_id
        and (
          public.is_admin()
          or i.reporter_id = auth.uid()
          or (public.is_officer() and i.assigned_officer_id = auth.uid())
        )
    );
$$;

revoke all on function public.can_access_issue(uuid) from public, anon;
grant execute on function public.can_access_issue(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Restrict SELECT on public.issues (owner, admin, active assigned officer)
--    Drops the permissive 0001 "Issues are public" SELECT policy.
--    All existing INSERT, UPDATE, DELETE policies & triggers remain intact.
-- ---------------------------------------------------------------------
drop policy if exists "Issues are public" on public.issues;
drop policy if exists "Authorized users view issues" on public.issues;

create policy "Authorized users view issues"
  on public.issues
  for select
  to authenticated
  using (
    public.is_admin()
    or auth.uid() = reporter_id
    or (public.is_officer() and auth.uid() = assigned_officer_id)
  );

-- ---------------------------------------------------------------------
-- 3. Restrict SELECT on public.status_history
--    Drops the permissive 0001 "History is public" SELECT policy.
-- ---------------------------------------------------------------------
drop policy if exists "History is public" on public.status_history;
drop policy if exists "Authorized users view status history" on public.status_history;

create policy "Authorized users view status history"
  on public.status_history
  for select
  to authenticated
  using (public.can_access_issue(issue_id));

-- ---------------------------------------------------------------------
-- 4. Restrict SELECT & INSERT on public.comments
--    Drops the permissive 0001 "Comments are public" SELECT policy and
--    tightens "Logged-in users comment" INSERT policy so unauthorized
--    users cannot read or post comments on another citizen's complaint.
--    Preserves "Authors delete comments" DELETE policy.
-- ---------------------------------------------------------------------
drop policy if exists "Comments are public" on public.comments;
drop policy if exists "Authorized users view comments" on public.comments;

create policy "Authorized users view comments"
  on public.comments
  for select
  to authenticated
  using (public.can_access_issue(issue_id));

drop policy if exists "Logged-in users comment" on public.comments;

create policy "Logged-in users comment"
  on public.comments
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.can_access_issue(issue_id)
  );

-- ---------------------------------------------------------------------
-- 5. Restrict SELECT & INSERT on public.upvotes
--    Drops the permissive 0001 "Upvotes are public" SELECT policy and
--    tightens "Logged-in users upvote" INSERT policy so unauthorized
--    users cannot view or upvote another citizen's complaint.
--    Preserves "Users remove own upvote" DELETE policy.
-- ---------------------------------------------------------------------
drop policy if exists "Upvotes are public" on public.upvotes;
drop policy if exists "Authorized users view upvotes" on public.upvotes;

create policy "Authorized users view upvotes"
  on public.upvotes
  for select
  to authenticated
  using (public.can_access_issue(issue_id));

drop policy if exists "Logged-in users upvote" on public.upvotes;

create policy "Logged-in users upvote"
  on public.upvotes
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.can_access_issue(issue_id)
  );

-- ---------------------------------------------------------------------
-- 6. Preserve Aggregate-Only Citywide KPIs (`public.issue_stats`)
--    Original 0001 view options & exact column types:
--      with (security_invoker = true)
--      (total bigint, open bigint, resolved bigint, rejected bigint,
--       avg_resolution_days numeric)
--    Because `public.issue_stats` runs with `security_invoker = true`,
--    revoking `anon` SELECT on `public.issues` would break the homepage
--    KPI counters. This SECURITY DEFINER function exposes ONLY those 5
--    aggregate numbers (zero complaint rows, titles, locations, or PII)
--    with unambiguous PostgreSQL FILTER + cast syntax, matching the
--    original view's exact column names, order, and types so
--    CREATE OR REPLACE VIEW succeeds without dropping dependencies.
-- ---------------------------------------------------------------------
create or replace function public.get_public_issue_stats()
returns table (
  total               bigint,
  open                bigint,
  resolved            bigint,
  rejected            bigint,
  avg_resolution_days numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*)                                                                   as total,
    count(*) filter (where status in ('reported','acknowledged','in_progress')) as open,
    count(*) filter (where status = 'resolved')                                as resolved,
    count(*) filter (where status = 'rejected')                                as rejected,
    round(
      (
        avg(extract(epoch from (resolved_at - created_at)) / 86400.0)
          filter (where resolved_at is not null)
      )::numeric,
      1
    )                                                                          as avg_resolution_days
  from public.issues;
$$;

revoke all on function public.get_public_issue_stats() from public;
grant execute on function public.get_public_issue_stats() to anon, authenticated;

create or replace view public.issue_stats
with (security_invoker = true) as
select total, open, resolved, rejected, avg_resolution_days
from public.get_public_issue_stats();

-- ---------------------------------------------------------------------
-- 7. Least-Privilege Grants (Revoke PUBLIC & Anonymous Access)
--    Explicitly revokes all privileges from BOTH `public` and `anon`
--    so `anon` cannot inherit SELECT via `PUBLIC`. Preserves existing
--    `authenticated` grants (now enforced by strict RLS policies).
-- ---------------------------------------------------------------------
revoke all on table
  public.issues,
  public.status_history,
  public.comments,
  public.upvotes
from public, anon;

revoke all on table public.issue_stats from public;

grant select on table
  public.departments,
  public.categories,
  public.issue_stats
to anon;

grant select on table public.issue_stats to authenticated;

-- =====================================================================
-- POST-MIGRATION VERIFICATION QUERIES (run manually after executing 0007)
-- =====================================================================
-- 1) Confirm NO permissive `using (true)` policies remain on the 4 tables:
--    select tablename, policyname, cmd, roles, qual, with_check
--    from pg_policies
--    where schemaname = 'public'
--      and tablename in ('issues', 'status_history', 'comments', 'upvotes')
--    order by tablename, cmd, policyname;
--
-- 2) Confirm SECURITY DEFINER ownership (`postgres` with BYPASSRLS):
--    select proname, pg_get_userbyid(proowner) as owner, prosecdef, proconfig
--    from pg_proc
--    where pronamespace = 'public'::regnamespace
--      and proname in ('is_admin', 'is_officer', 'can_access_issue', 'get_public_issue_stats');
--
-- 3) Inspect table privileges for PUBLIC, anon, and authenticated:
--    select table_name, grantee, privilege_type
--    from information_schema.role_table_grants
--    where table_schema = 'public'
--      and grantee in ('PUBLIC', 'anon', 'authenticated')
--      and table_name in ('issues', 'status_history', 'comments', 'upvotes', 'issue_stats', 'departments', 'categories')
--    order by table_name, grantee, privilege_type;
-- =====================================================================
