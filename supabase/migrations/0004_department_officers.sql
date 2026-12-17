-- =====================================================================
-- CiviTrack: Department Assignment & Officer Management (Migration 0004)
-- Hardened version — DO NOT auto-execute; run manually in
-- Supabase Dashboard -> SQL Editor -> New query AFTER:
--   1. 0001_schema.sql
--   2. 0002_lookup_data.sql
--   3. 0003_notifications.sql
--
-- IMPORTANT — PostgreSQL Enum Transaction Requirement:
--   PostgreSQL does not allow a newly added enum value (`'officer'`) to
--   be cast as a typed enum literal inside the same transaction where
--   `ALTER TYPE ... ADD VALUE` ran.
--   - Recommended: Run Part 0 (`ALTER TYPE ...`) first as its own query,
--     then run Parts 1–7.
--   - Safeguard: Every function below compares `role::text = 'officer'`
--     so even running the full file in Supabase SQL Editor succeeds cleanly.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Extend user_role enum with 'officer'
--    (Run this statement first if executing inside a manual transaction)
-- ---------------------------------------------------------------------
alter type public.user_role add value if not exists 'officer';

-- ---------------------------------------------------------------------
-- 1. Private Officers Roster Table
--    Stores department assignment, designation, and active status.
--    Protected by strict RLS: ONLY admins and the officer themselves
--    can SELECT rows (citizens and anon have ZERO access).
-- ---------------------------------------------------------------------
create table if not exists public.officers (
  user_id       uuid primary key references public.profiles (id) on delete cascade,
  department_id int  not null references public.departments (id) on delete restrict,
  designation   text not null default 'Field Officer' check (char_length(designation) between 2 and 100),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists officers_dept_active_idx
  on public.officers (department_id, is_active);

-- ---------------------------------------------------------------------
-- 2. Add Officer Assignment Columns to public.issues
--    Existing issues remain untouched (assigned_officer_id = null).
-- ---------------------------------------------------------------------
alter table public.issues
  add column if not exists assigned_officer_id uuid references public.officers (user_id) on delete set null,
  add column if not exists assigned_at         timestamptz,
  add column if not exists assigned_by         uuid references public.profiles (id) on delete set null;

create index if not exists issues_assigned_officer_idx
  on public.issues (assigned_officer_id, status);

-- Guard immutable columns and prevent changing an officer's department
-- while any complaints remain assigned to them (deactivation remains allowed).
create or replace function public.officers_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.user_id is distinct from old.user_id then
      raise exception 'Officer user_id cannot be modified';
    end if;
    if new.created_at is distinct from old.created_at then
      raise exception 'Officer created_at cannot be modified';
    end if;
  end if;

  if new.department_id is distinct from old.department_id then
    if exists (
      select 1
      from public.issues i
      where i.assigned_officer_id = old.user_id
    ) then
      raise exception 'Cannot change officer department while complaints are still assigned to this officer. Reassign or unassign those complaints first.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists officers_before_update on public.officers;
create trigger officers_before_update
  before update on public.officers
  for each row execute function public.officers_before_update();

-- ---------------------------------------------------------------------
-- 3. Active Officer Helper Function
-- ---------------------------------------------------------------------
create or replace function public.is_officer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.officers o on o.user_id = p.id
    where p.id = auth.uid()
      and p.role::text = 'officer'
      and o.is_active = true
  );
$$;

revoke all on function public.is_officer() from public;
grant execute on function public.is_officer() to authenticated;

-- Clean up any earlier helper if previously drafted
drop function if exists public.validate_issue_officer_assignment(uuid, int);

-- ---------------------------------------------------------------------
-- 4. Hardened Issue Integrity Triggers & Status Update RPC
--    Preserves ALL original 0001_schema.sql behavior:
--      - Citizen complaint submission & editing (while status = 'reported')
--      - Admin complaint management & auto-routing of department_id
--      - Upvote & comment counter triggers (`civitrack.counter_bypass = 'on'`)
--      - Status history logging (`issues_log_status`) & notifications (`0003`)
--    Adds:
--      - Inlined officer-existence, active-status, and same-department
--        validation directly in issues_before_insert & issues_before_update
--        (works with invoker privileges for admins & direct DB ops without
--        exposing any callable validation oracle to authenticated users)
--      - Strictly scoped status/remarks updates for active assigned officers
--        (with mandatory remarks when rejecting)
-- ---------------------------------------------------------------------
create or replace function public.issues_before_insert()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_cat_dept       int;
  v_officer_dept   int;
  v_officer_active boolean;
  v_profile_role   text;
begin
  select default_department_id into v_cat_dept
  from public.categories where id = new.category_id;

  if auth.uid() is not null then
    -- Counter & timestamp integrity: never trust client-supplied counters or dates
    new.upvote_count  := 0;
    new.comment_count := 0;
    new.created_at    := now();
    new.updated_at    := now();
    new.resolved_at   := null;

    if not public.is_admin() then
      -- Citizens & officers filing a complaint cannot spoof operational or assignment fields
      new.reporter_id          := auth.uid();
      new.status               := 'reported';
      new.priority             := 'medium';
      new.department_id        := v_cat_dept;
      new.assigned_officer_id  := null;
      new.assigned_at          := null;
      new.assigned_by          := null;
      new.resolution_note      := null;
      new.resolution_photo_url := null;
    else
      -- Admins creating an issue still get auto-routed department if omitted and accurate resolved_at
      if new.department_id is null then
        new.department_id := v_cat_dept;
      end if;
      if new.status = 'resolved' then
        new.resolved_at := now();
      end if;
    end if;
  else
    -- Direct SQL Editor / backend insert (auth.uid() is null)
    if new.department_id is null then
      new.department_id := v_cat_dept;
    end if;
  end if;

  -- Unconditional inlined officer-assignment validation (API admins + direct DB inserts)
  if new.assigned_officer_id is not null then
    select o.department_id, o.is_active, p.role::text
      into v_officer_dept, v_officer_active, v_profile_role
    from public.officers o
    join public.profiles p on p.id = o.user_id
    where o.user_id = new.assigned_officer_id;

    if not found or v_profile_role <> 'officer' then
      raise exception 'Assigned officer does not exist or does not hold the officer role';
    end if;

    if not v_officer_active then
      raise exception 'Inactive officers cannot be assigned to a complaint';
    end if;

    if new.department_id is null or v_officer_dept is distinct from new.department_id then
      raise exception 'Assigned officer department must match the complaint department';
    end if;

    if auth.uid() is not null then
      new.assigned_at := now();
      new.assigned_by := auth.uid();
    else
      new.assigned_at := coalesce(new.assigned_at, now());
    end if;
  else
    new.assigned_at := null;
    new.assigned_by := null;
  end if;

  return new;
end;
$$;

create or replace function public.issues_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_is_counter_trigger boolean := coalesce(current_setting('civitrack.counter_bypass', true), '') = 'on';
  v_is_admin           boolean;
  v_is_assigned_off    boolean;
  v_officer_dept       int;
  v_officer_active     boolean;
  v_profile_role       text;
begin
  -- If this update came strictly from the upvote/comment counter trigger, preserve exact 0001 behavior
  if v_is_counter_trigger then
    if auth.uid() is not null then
      if new.id is distinct from old.id then
        raise exception 'Issue id cannot be modified';
      end if;
      if new.reporter_id is distinct from old.reporter_id then
        raise exception 'Issue reporter_id cannot be modified';
      end if;
      if new.created_at is distinct from old.created_at then
        raise exception 'Issue created_at cannot be modified';
      end if;
    end if;
    return new;
  end if;

  if auth.uid() is not null then
    -- Immutable identity & creation timestamp for ALL API callers
    if new.id is distinct from old.id then
      raise exception 'Issue id cannot be modified';
    end if;

    if new.reporter_id is distinct from old.reporter_id then
      raise exception 'Issue reporter_id cannot be modified';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Issue created_at cannot be modified';
    end if;

    -- Counter integrity: block direct edits to upvote_count / comment_count even by admins
    if new.upvote_count is distinct from old.upvote_count
       or new.comment_count is distinct from old.comment_count then
      raise exception 'Issue counters are managed automatically and cannot be modified directly';
    end if;

    v_is_admin := public.is_admin();
    v_is_assigned_off := (not v_is_admin)
      and public.is_officer()
      and old.assigned_officer_id = auth.uid();

    if v_is_admin then
      -- Preserve server-managed assignment audit fields unless assigned_officer_id changes below
      if new.assigned_officer_id is not distinct from old.assigned_officer_id then
        new.assigned_at := old.assigned_at;
        new.assigned_by := old.assigned_by;
      end if;

    elsif v_is_assigned_off then
      -- Active assigned officer can ONLY update status and resolution_note
      if new.category_id             is distinct from old.category_id
         or new.department_id        is distinct from old.department_id
         or new.assigned_officer_id  is distinct from old.assigned_officer_id
         or new.assigned_at          is distinct from old.assigned_at
         or new.assigned_by          is distinct from old.assigned_by
         or new.title                is distinct from old.title
         or new.description          is distinct from old.description
         or new.photo_url            is distinct from old.photo_url
         or new.lat                  is distinct from old.lat
         or new.lng                  is distinct from old.lng
         or new.address              is distinct from old.address
         or new.ward                 is distinct from old.ward
         or new.priority             is distinct from old.priority
         or new.resolution_photo_url is distinct from old.resolution_photo_url
         or new.resolved_at          is distinct from old.resolved_at then
        raise exception 'Officers can only update status and remarks on their assigned complaints';
      end if;

      if new.status not in ('acknowledged', 'in_progress', 'resolved', 'rejected') then
        raise exception 'Officers can only set status to acknowledged, in_progress, resolved, or rejected';
      end if;

      if new.status = 'rejected' and coalesce(trim(new.resolution_note), '') = '' then
        raise exception 'Remarks are required when rejecting a complaint';
      end if;

    else
      -- Citizen (reporter editing own issue while status = 'reported')
      if new.status                  is distinct from old.status
         or new.priority             is distinct from old.priority
         or new.department_id        is distinct from old.department_id
         or new.assigned_officer_id  is distinct from old.assigned_officer_id
         or new.assigned_at          is distinct from old.assigned_at
         or new.assigned_by          is distinct from old.assigned_by
         or new.resolution_note      is distinct from old.resolution_note
         or new.resolution_photo_url is distinct from old.resolution_photo_url
         or new.resolved_at          is distinct from old.resolved_at then
        raise exception 'Only admins can change status, priority, department, assignment or resolution fields';
      end if;

      -- Re-route default department automatically if reporter changes category while still `reported`
      if new.category_id is distinct from old.category_id then
        select default_department_id into new.department_id
        from public.categories where id = new.category_id;
      end if;
    end if;

    -- Server-authoritative updated_at & resolved_at timestamps (cannot be forged by client payload)
    new.updated_at := now();

    if new.status = 'resolved' and old.status is distinct from 'resolved' then
      new.resolved_at := now();
    elsif new.status is distinct from 'resolved' then
      new.resolved_at := null;
    else
      new.resolved_at := old.resolved_at;
    end if;
  end if;

  -- Unconditional inlined officer-assignment validation (API admins + direct DB updates):
  -- Runs whenever assigned_officer_id OR department_id changes, preventing cross-department
  -- mismatches (e.g., changing department_id without reassigning/clearing assigned_officer_id)
  -- and blocking assignment of inactive or nonexistent officers.
  if new.assigned_officer_id is distinct from old.assigned_officer_id
     or new.department_id is distinct from old.department_id then
    if new.assigned_officer_id is null then
      new.assigned_at := null;
      new.assigned_by := null;
    else
      select o.department_id, o.is_active, p.role::text
        into v_officer_dept, v_officer_active, v_profile_role
      from public.officers o
      join public.profiles p on p.id = o.user_id
      where o.user_id = new.assigned_officer_id;

      if not found or v_profile_role <> 'officer' then
        raise exception 'Assigned officer does not exist or does not hold the officer role';
      end if;

      if not v_officer_active then
        raise exception 'Inactive officers cannot be assigned to a complaint';
      end if;

      if new.department_id is null or v_officer_dept is distinct from new.department_id then
        raise exception 'Assigned officer department must match the complaint department';
      end if;

      if new.assigned_officer_id is distinct from old.assigned_officer_id then
        if auth.uid() is not null then
          new.assigned_at := now();
          new.assigned_by := auth.uid();
        else
          new.assigned_at := coalesce(new.assigned_at, now());
        end if;
      end if;
    end if;
  end if;

  return new;
end;
$$;

-- Update status RPC: allow admins OR the currently assigned active officer
-- Preserves exact 0001_schema.sql behavior (`civitrack.status_note`, `resolution_note`, status_history + notifications)
create or replace function public.update_issue_status(
  p_issue_id uuid,
  p_status   public.issue_status,
  p_note     text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_is_admin        boolean := public.is_admin();
  v_is_assigned_off boolean := false;
begin
  if not v_is_admin then
    select exists (
      select 1
      from public.issues i
      where i.id = p_issue_id
        and i.assigned_officer_id = auth.uid()
    ) and public.is_officer()
    into v_is_assigned_off;

    if not v_is_assigned_off then
      raise exception 'Only admins or the assigned active officer can update complaint status';
    end if;

    if p_status not in ('acknowledged', 'in_progress', 'resolved', 'rejected') then
      raise exception 'Officers can only set status to acknowledged, in_progress, resolved, or rejected';
    end if;

    if p_status = 'rejected' and coalesce(trim(p_note), '') = '' then
      raise exception 'Remarks are required when rejecting a complaint';
    end if;
  end if;

  perform set_config('civitrack.status_note', coalesce(left(p_note, 1000), ''), true);

  update public.issues
     set status = p_status,
         resolution_note = case
           when p_status in ('resolved', 'rejected') then coalesce(nullif(trim(p_note), ''), resolution_note)
           else resolution_note
         end
   where id = p_issue_id;
end;
$$;

revoke all on function public.update_issue_status(uuid, public.issue_status, text) from public;
grant execute on function public.update_issue_status(uuid, public.issue_status, text) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Row Level Security for public.officers & Officer Issue Updates
-- ---------------------------------------------------------------------
alter table public.officers enable row level security;

drop policy if exists "Admins and self read officers" on public.officers;
drop policy if exists "Admins manage officers"        on public.officers;

create policy "Admins and self read officers"
  on public.officers for select to authenticated
  using (public.is_admin() or auth.uid() = user_id);

create policy "Admins manage officers"
  on public.officers for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Scoped UPDATE policy on public.issues for assigned active officers
drop policy if exists "Officers update assigned issues" on public.issues;
create policy "Officers update assigned issues"
  on public.issues for update to authenticated
  using (public.is_officer() and assigned_officer_id = auth.uid())
  with check (public.is_officer() and assigned_officer_id = auth.uid());

-- ---------------------------------------------------------------------
-- 6. Explicit Least-Privilege Grants (matches disabled auto-grant setting)
-- ---------------------------------------------------------------------
revoke all on table public.officers from public, anon, authenticated;
revoke all on function public.officers_before_update() from public;

grant select, insert, update, delete on table public.officers to authenticated;

-- ---------------------------------------------------------------------
-- 7. Scoped Private Storage Photo Policy for Assigned Active Officers
--    Replaces ONLY `"Owners and admins view photos"` from 0001_schema.sql.
--    Original INSERT (`"Users upload image to own folder"`) and DELETE
--    (`"Users delete own photos or admins delete"`) policies stay intact.
-- ---------------------------------------------------------------------
drop policy if exists "Owners and admins view photos" on storage.objects;
create policy "Owners and admins view photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'issue-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or (
        public.is_officer()
        and exists (
          select 1
          from public.issues i
          where i.assigned_officer_id = auth.uid()
            and (i.photo_url = storage.objects.name or i.resolution_photo_url = storage.objects.name)
        )
      )
    )
  );
