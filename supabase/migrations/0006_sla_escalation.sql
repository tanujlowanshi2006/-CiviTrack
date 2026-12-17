-- =====================================================================
-- CiviTrack: SLA & Automatic Complaint Escalation (Migration 0006)
-- DO NOT auto-execute; run manually in Supabase Dashboard -> SQL Editor
-- AFTER:
--   1. 0001_schema.sql
--   2. 0002_lookup_data.sql
--   3. 0003_notifications.sql
--   4. 0004_department_officers.sql
--   5. 0005_complaint_feedback.sql
--
-- Architecture:
--   - `public.sla_rules`: Admin-configurable deadlines & escalation intervals
--     per `public.issue_priority` (`critical`, `high`, `medium`, `low`/Normal).
--   - `public.issues` SLA columns: `sla_started_at`, `sla_due_at`,
--     `sla_closed_at`, `sla_breached`, `escalation_level`, `escalated_at`.
--   - `public.sla_escalations`: Immutable audit log with UNIQUE(issue_id, escalation_level)
--     guaranteeing zero duplicate escalations.
--   - `public.sla_job_runs`: Scheduler execution & failure monitoring log.
--   - `public.notifications`: Reused & extended with `notification_type` and
--     `escalation_id` + partial unique indexes for idempotent alerts.
--   - `public.run_sla_escalation_job(text)`: Idempotent SECURITY DEFINER job
--     designed for Supabase `pg_cron` (every 15 minutes) or admin trigger.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Configurable SLA Rules Table
-- ---------------------------------------------------------------------
create table if not exists public.sla_rules (
  priority                  public.issue_priority primary key,
  label                     text not null check (char_length(label) between 2 and 60),
  resolution_hours          int  not null check (resolution_hours between 1 and 720),
  due_soon_threshold_hours  int  not null check (due_soon_threshold_hours >= 1 and due_soon_threshold_hours < resolution_hours),
  escalation_interval_hours int  not null check (escalation_interval_hours between 1 and 168),
  max_escalation_level      smallint not null default 3 check (max_escalation_level between 1 and 3),
  l1_authority              text not null default 'Department Head' check (char_length(l1_authority) between 2 and 120),
  l2_authority              text not null default 'Zonal Commissioner' check (char_length(l2_authority) between 2 and 120),
  l3_authority              text not null default 'Municipal Commissioner' check (char_length(l3_authority) between 2 and 120),
  updated_at                timestamptz not null default now(),
  updated_by                uuid references public.profiles (id) on delete set null
);

-- Seed sensible defaults (idempotent: never overwrites admin customizations on re-run)
insert into public.sla_rules (
  priority, label, resolution_hours, due_soon_threshold_hours,
  escalation_interval_hours, max_escalation_level,
  l1_authority, l2_authority, l3_authority
) values
  ('critical', 'Critical',      24,  6, 12, 3, 'Department Head', 'Zonal Commissioner', 'Municipal Commissioner'),
  ('high',     'High',          48, 12, 24, 3, 'Department Head', 'Zonal Commissioner', 'Municipal Commissioner'),
  ('medium',   'Medium',        72, 18, 24, 3, 'Department Head', 'Zonal Commissioner', 'Municipal Commissioner'),
  ('low',      'Normal / Low', 120, 24, 48, 3, 'Department Head', 'Zonal Commissioner', 'Municipal Commissioner')
on conflict (priority) do nothing;

create or replace function public.sla_rules_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.priority is distinct from old.priority then
      raise exception 'SLA rule priority key cannot be modified';
    end if;
    new.updated_by := auth.uid();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists sla_rules_before_update on public.sla_rules;
create trigger sla_rules_before_update
  before update on public.sla_rules
  for each row execute function public.sla_rules_before_update();

-- ---------------------------------------------------------------------
-- 2. Add SLA Tracking Columns to public.issues
-- ---------------------------------------------------------------------
alter table public.issues
  add column if not exists sla_started_at   timestamptz not null default now(),
  add column if not exists sla_due_at       timestamptz,
  add column if not exists sla_closed_at    timestamptz,
  add column if not exists sla_breached     boolean not null default false,
  add column if not exists escalation_level smallint not null default 0 check (escalation_level between 0 and 3),
  add column if not exists escalated_at     timestamptz;

create index if not exists issues_sla_active_idx
  on public.issues (sla_due_at, status)
  where status not in ('resolved', 'rejected');

create index if not exists issues_escalation_level_idx
  on public.issues (escalation_level, escalated_at desc);

-- ---------------------------------------------------------------------
-- 3. Escalation Audit Log & Job Run Monitoring Tables
-- ---------------------------------------------------------------------
create table if not exists public.sla_escalations (
  id                     uuid primary key default gen_random_uuid(),
  issue_id               uuid not null references public.issues (id) on delete cascade,
  escalation_level       smallint not null check (escalation_level between 1 and 3),
  escalated_to_authority text not null check (char_length(escalated_to_authority) between 2 and 120),
  reason                 text not null check (char_length(reason) between 3 and 500),
  overdue_hours          numeric(10, 2) not null default 0 check (overdue_hours >= 0),
  triggered_by           text not null default 'pg_cron' check (char_length(triggered_by) <= 60),
  created_at             timestamptz not null default now(),
  unique (issue_id, escalation_level)
);

create index if not exists sla_escalations_issue_idx
  on public.sla_escalations (issue_id, created_at desc);

create index if not exists sla_escalations_created_idx
  on public.sla_escalations (created_at desc);

create table if not exists public.sla_job_runs (
  id                  uuid primary key default gen_random_uuid(),
  triggered_by        text not null default 'pg_cron',
  status              text not null check (status in ('running', 'succeeded', 'failed')),
  checked_count       int not null default 0,
  breached_marked     int not null default 0,
  escalations_created int not null default 0,
  notifications_sent  int not null default 0,
  error_message       text,
  started_at          timestamptz not null default now(),
  finished_at         timestamptz
);

create index if not exists sla_job_runs_started_idx
  on public.sla_job_runs (started_at desc);

-- ---------------------------------------------------------------------
-- 4. Reuse & Extend public.notifications for Idempotent SLA Alerts
--    Reopened-complaint notification policy:
--      One `sla_overdue` alert per (issue_id, admin user_id) lifetime is
--      intentional because reopening resumes the original SLA clock and
--      preserves historical alerts/escalations; any subsequent higher
--      escalation tier (L2/L3) still fires a fresh `sla_escalation` alert.
-- ---------------------------------------------------------------------
alter table public.notifications
  add column if not exists notification_type text not null default 'status_change'
    check (notification_type in ('status_change', 'sla_overdue', 'sla_escalation')),
  add column if not exists escalation_id uuid references public.sla_escalations (id) on delete set null;

create unique index if not exists notifications_escalation_user_uniq
  on public.notifications (escalation_id, user_id)
  where escalation_id is not null;

create unique index if not exists notifications_sla_overdue_user_uniq
  on public.notifications (issue_id, user_id)
  where notification_type = 'sla_overdue';

-- Keep notifications immutability guard updated for the new columns
create or replace function public.notifications_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.id is distinct from old.id
       or new.user_id is distinct from old.user_id
       or new.issue_id is distinct from old.issue_id
       or new.status_history_id is distinct from old.status_history_id
       or new.old_status is distinct from old.old_status
       or new.new_status is distinct from old.new_status
       or new.note is distinct from old.note
       or new.notification_type is distinct from old.notification_type
       or new.escalation_id is distinct from old.escalation_id
       or new.created_at is distinct from old.created_at then
      raise exception 'Notification details are immutable; only read state can be updated';
    end if;

    if new.is_read and not old.is_read then
      new.read_at := now();
    elsif not new.is_read then
      new.read_at := null;
    else
      new.read_at := old.read_at;
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Update Issue Triggers to Automatically Maintain SLA Timers
--    Preserves 100% of 0001_schema.sql & 0004_department_officers.sql logic.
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
  v_res_hours      int;
begin
  select default_department_id into v_cat_dept
  from public.categories where id = new.category_id;

  if auth.uid() is not null then
    new.upvote_count  := 0;
    new.comment_count := 0;
    new.created_at    := now();
    new.updated_at    := now();
    new.resolved_at   := null;

    if not public.is_admin() then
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
      if new.department_id is null then
        new.department_id := v_cat_dept;
      end if;
      if new.status = 'resolved' then
        new.resolved_at := now();
      end if;
    end if;
  else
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

  -- Automatic SLA initialization from configurable `public.sla_rules`
  select resolution_hours into v_res_hours
  from public.sla_rules
  where priority = new.priority;

  v_res_hours := coalesce(v_res_hours, 72);
  new.sla_started_at   := coalesce(new.created_at, now());
  new.sla_due_at       := new.sla_started_at + make_interval(hours => v_res_hours);
  new.escalation_level := 0;
  new.escalated_at     := null;

  if new.status in ('resolved', 'rejected') then
    new.sla_closed_at := coalesce(new.resolved_at, now());
    new.sla_breached  := new.sla_closed_at > new.sla_due_at;
  else
    new.sla_closed_at := null;
    new.sla_breached  := false;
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
  -- Only trusted SECURITY DEFINER internal functions / DB owner (never PostgREST `anon`,
  -- `authenticated`, or `authenticator`) may activate counter_bypass or sla_bypass.
  -- `counter_bypass` additionally requires `pg_trigger_depth() > 1` (invoked from upvotes/comments triggers).
  v_is_trusted_internal boolean := current_user not in ('anon', 'authenticated', 'authenticator');
  v_is_counter_trigger  boolean := v_is_trusted_internal
    and pg_trigger_depth() > 1
    and coalesce(current_setting('civitrack.counter_bypass', true), '') = 'on';
  v_is_sla_bypass       boolean := v_is_trusted_internal
    and coalesce(current_setting('civitrack.sla_bypass', true), '') = 'on';
  v_is_admin            boolean;
  v_is_assigned_off     boolean;
  v_officer_dept        int;
  v_officer_active      boolean;
  v_profile_role        text;
  v_res_hours           int;
begin
  -- Counter triggers or internal SLA scheduler bypass
  if v_is_counter_trigger or v_is_sla_bypass then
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
    if new.id is distinct from old.id then
      raise exception 'Issue id cannot be modified';
    end if;

    if new.reporter_id is distinct from old.reporter_id then
      raise exception 'Issue reporter_id cannot be modified';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Issue created_at cannot be modified';
    end if;

    if new.upvote_count is distinct from old.upvote_count
       or new.comment_count is distinct from old.comment_count then
      raise exception 'Issue counters are managed automatically and cannot be modified directly';
    end if;

    -- SLA & escalation fields are strictly server/scheduler-managed for all API callers
    if new.sla_started_at      is distinct from old.sla_started_at
       or new.sla_due_at       is distinct from old.sla_due_at
       or new.sla_closed_at    is distinct from old.sla_closed_at
       or new.sla_breached     is distinct from old.sla_breached
       or new.escalation_level is distinct from old.escalation_level
       or new.escalated_at     is distinct from old.escalated_at then
      raise exception 'SLA and escalation fields are managed automatically and cannot be modified directly';
    end if;

    v_is_admin := public.is_admin();
    v_is_assigned_off := (not v_is_admin)
      and public.is_officer()
      and old.assigned_officer_id = auth.uid();

    if v_is_admin then
      if new.assigned_officer_id is not distinct from old.assigned_officer_id then
        new.assigned_at := old.assigned_at;
        new.assigned_by := old.assigned_by;
      end if;

    elsif v_is_assigned_off then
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

      if new.category_id is distinct from old.category_id then
        select default_department_id into new.department_id
        from public.categories where id = new.category_id;
      end if;
    end if;

    new.updated_at := now();

    if new.status = 'resolved' and old.status is distinct from 'resolved' then
      new.resolved_at := now();
    elsif new.status is distinct from 'resolved' then
      new.resolved_at := null;
    else
      new.resolved_at := old.resolved_at;
    end if;
  end if;

  -- Unconditional inlined officer-assignment validation (API admins + direct DB updates)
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

  -- Recalculate SLA deadline if priority changed while complaint is still open
  if new.priority is distinct from old.priority
     and new.status not in ('resolved', 'rejected') then
    select resolution_hours into v_res_hours
    from public.sla_rules
    where priority = new.priority;
    v_res_hours := coalesce(v_res_hours, 72);
    new.sla_due_at := coalesce(old.sla_started_at, old.created_at, now()) + make_interval(hours => v_res_hours);
  end if;

  -- Stop active SLA timer when complaint transitions to Resolved or Rejected.
  -- Reopened complaint policy:
  --   Resumes the ORIGINAL SLA clock (`sla_started_at`, `sla_due_at`) and preserves
  --   all existing `sla_escalations` audit rows and `escalation_level` / `escalated_at`
  --   (never resets audit history). Re-evaluates `sla_breached` against original `sla_due_at`.
  if new.status in ('resolved', 'rejected') and old.status not in ('resolved', 'rejected') then
    new.sla_closed_at := now();
    if new.sla_due_at is not null and new.sla_closed_at > new.sla_due_at then
      new.sla_breached := true;
    end if;
  elsif new.status not in ('resolved', 'rejected') and old.status in ('resolved', 'rejected') then
    new.sla_closed_at := null;
    new.sla_breached  := (new.sla_due_at is not null and now() > new.sla_due_at);
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Safe Idempotent Backfill for Existing Complaints
--    Runs with `civitrack.sla_bypass = 'on'` so existing records get
--    accurate SLA deadlines without altering updated_at or officer data.
-- ---------------------------------------------------------------------
do $$
begin
  perform set_config('civitrack.sla_bypass', 'on', true);

  update public.issues i
     set sla_started_at = i.created_at,
         sla_due_at     = i.created_at + make_interval(hours => coalesce(r.resolution_hours, 72)),
         sla_closed_at  = case
           when i.status in ('resolved', 'rejected') then coalesce(i.resolved_at, i.updated_at, i.created_at)
           else null
         end,
         sla_breached   = case
           when i.status in ('resolved', 'rejected') then
             coalesce(i.resolved_at, i.updated_at, i.created_at) > (i.created_at + make_interval(hours => coalesce(r.resolution_hours, 72)))
           else
             now() > (i.created_at + make_interval(hours => coalesce(r.resolution_hours, 72)))
         end
    from public.sla_rules r
   where r.priority = i.priority
     and i.sla_due_at is null;

  perform set_config('civitrack.sla_bypass', '', true);
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Idempotent SLA Breach & Automatic Escalation Scheduler Function
--    Called by Supabase `pg_cron` (recommended) or admin-only RPC wrapper.
--    Never silently reassigns `assigned_officer_id`.
--
--    Notification Recipient Limitation:
--      CiviTrack currently uses a single `admin` role in `public.profiles`
--      with no separate user-to-authority directory. Accordingly, overdue
--      and escalation notifications are delivered to all `admin` accounts
--      in `public.notifications`, with the configured authority tier label
--      (L1/L2/L3) recorded in `public.sla_escalations` and the alert body.
--    Concurrency & Monitoring Notes:
--      - Uses non-blocking `pg_try_advisory_xact_lock(...)` so overlapping
--        scheduler runs skip cleanly without deadlocking or blocking normal
--        complaint updates.
--      - Locks candidate `public.issues` rows in deterministic `ORDER BY i.id`
--        with `FOR UPDATE OF i SKIP LOCKED` so complaints being resolved or
--        rejected concurrently by an admin/officer are never raced or blocked.
--      - Uses an inner subtransaction so runtime errors roll back partial
--        SLA writes while persistently committing `status = 'failed'` to
--        `public.sla_job_runs` (and emitting `RAISE WARNING`). Because the
--        outer call returns JSON `{ status: 'failed' }` to preserve the
--        failure log, monitor `public.sla_job_runs` (and `/admin/sla`) as
--        the authoritative job health source rather than `pg_cron.job_run_details` alone.
-- ---------------------------------------------------------------------
create or replace function public.run_sla_escalation_job(
  p_triggered_by text default 'pg_cron'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lock_acquired boolean;
  v_run_id        uuid;
  v_checked       int := 0;
  v_breached      int := 0;
  v_escalations   int := 0;
  v_notifs        int := 0;
  v_rec           record;
  v_overdue_hours numeric(10, 2);
  v_target_level  smallint;
  v_lvl           smallint;
  v_authority     text;
  v_esc_id        uuid;
  v_inserted_cnt  int;
  v_reason        text;
  v_err_msg       text;
begin
  -- Prevent overlapping scheduler runs without blocking normal complaint updates
  v_lock_acquired := pg_try_advisory_xact_lock(hashtext('civitrack_sla_escalation_job'));
  if not v_lock_acquired then
    return jsonb_build_object(
      'status', 'skipped_locked',
      'message', 'Another SLA escalation job is already running.'
    );
  end if;

  insert into public.sla_job_runs (triggered_by, status)
  values (coalesce(nullif(trim(p_triggered_by), ''), 'pg_cron'), 'running')
  returning id into v_run_id;

  -- Inner subtransaction ensures any runtime error rolls back ONLY partial SLA writes,
  -- while allowing the outer transaction to persistently record `status = 'failed'`
  -- and `error_message` in `public.sla_job_runs` without hiding the error.
  begin
    perform set_config('civitrack.sla_bypass', 'on', true);

    for v_rec in
      select
        i.id,
        i.title,
        i.status,
        i.priority,
        i.sla_due_at,
        i.sla_breached,
        i.escalation_level,
        r.escalation_interval_hours,
        r.max_escalation_level,
        r.l1_authority,
        r.l2_authority,
        r.l3_authority
      from public.issues i
      join public.sla_rules r on r.priority = i.priority
      where i.status not in ('resolved', 'rejected')
        and i.sla_due_at is not null
      order by i.id
      for update of i skip locked
    loop
      v_checked := v_checked + 1;

      if now() > v_rec.sla_due_at then
        v_overdue_hours := round((extract(epoch from (now() - v_rec.sla_due_at)) / 3600.0)::numeric, 2);

        -- 1) Mark SLA breached once if not already marked
        if not v_rec.sla_breached then
          update public.issues
             set sla_breached = true
           where id = v_rec.id
             and status not in ('resolved', 'rejected');
          v_breached := v_breached + 1;
        end if;

        -- 2) Send deduplicated overdue notification to admins (runs even for backfilled breached rows;
        --    `notifications_sla_overdue_user_uniq` + `ON CONFLICT DO NOTHING` ensures at most once per admin/complaint)
        insert into public.notifications (
          user_id, issue_id, old_status, new_status, note, notification_type, is_read
        )
        select
          p.id,
          v_rec.id,
          v_rec.status,
          v_rec.status,
          format('SLA Overdue: "%s" exceeded its %s SLA deadline by %s hours.', left(v_rec.title, 80), v_rec.priority, v_overdue_hours),
          'sla_overdue',
          false
        from public.profiles p
        where p.role::text = 'admin'
        on conflict do nothing;

        get diagnostics v_inserted_cnt = row_count;
        v_notifs := v_notifs + v_inserted_cnt;

        -- 3) Compute target escalation level (L1 at breach, +1 every escalation_interval_hours, strictly capped at 1..3)
        --    Preserves existing escalation_level on reopened complaints (only escalates higher unrecorded levels).
        v_target_level := least(
          least(v_rec.max_escalation_level, 3::smallint),
          (1 + floor(v_overdue_hours / greatest(v_rec.escalation_interval_hours, 1)))::smallint
        );

        if v_target_level > v_rec.escalation_level then
          for v_lvl in (v_rec.escalation_level + 1)..v_target_level loop
            v_authority := case v_lvl
              when 1 then v_rec.l1_authority
              when 2 then v_rec.l2_authority
              when 3 then v_rec.l3_authority
            end;

            v_reason := format(
              'Automatic Level %s escalation (%s): complaint overdue by %s hours past %s SLA deadline.',
              v_lvl, v_authority, v_overdue_hours, v_rec.priority
            );

            v_esc_id := null;
            insert into public.sla_escalations (
              issue_id, escalation_level, escalated_to_authority, reason, overdue_hours, triggered_by
            )
            values (
              v_rec.id, v_lvl, v_authority, v_reason, v_overdue_hours, coalesce(nullif(trim(p_triggered_by), ''), 'pg_cron')
            )
            on conflict (issue_id, escalation_level) do nothing
            returning id into v_esc_id;

            if v_esc_id is not null then
              v_escalations := v_escalations + 1;

              update public.issues
                 set escalation_level = greatest(escalation_level, v_lvl),
                     escalated_at     = now()
               where id = v_rec.id
                 and status not in ('resolved', 'rejected');

              -- Notify all municipal admin accounts (deduplicated per escalation_id + user_id).
              -- Note: CiviTrack currently routes admin alerts to all `profiles.role = 'admin'`
              -- accounts because no per-authority user mapping exists yet.
              insert into public.notifications (
                user_id, issue_id, old_status, new_status, note, notification_type, escalation_id, is_read
              )
              select
                p.id,
                v_rec.id,
                v_rec.status,
                v_rec.status,
                format('Escalation L%s [%s]: %s', v_lvl, v_authority, v_reason),
                'sla_escalation',
                v_esc_id,
                false
              from public.profiles p
              where p.role::text = 'admin'
              on conflict do nothing;

              get diagnostics v_inserted_cnt = row_count;
              v_notifs := v_notifs + v_inserted_cnt;
            end if;
          end loop;
        end if;
      end if;
    end loop;

    perform set_config('civitrack.sla_bypass', '', true);
  exception when others then
    v_err_msg := left(sqlerrm, 1000);
    perform set_config('civitrack.sla_bypass', '', true);

    update public.sla_job_runs
       set status        = 'failed',
           error_message = v_err_msg,
           finished_at   = now()
     where id = v_run_id;

    raise warning 'CiviTrack SLA escalation job (%) failed: %', v_run_id, v_err_msg;

    return jsonb_build_object(
      'run_id', v_run_id,
      'status', 'failed',
      'error', v_err_msg
    );
  end;

  update public.sla_job_runs
     set status              = 'succeeded',
         checked_count       = v_checked,
         breached_marked     = v_breached,
         escalations_created = v_escalations,
         notifications_sent  = v_notifs,
         finished_at         = now()
   where id = v_run_id;

  return jsonb_build_object(
    'run_id', v_run_id,
    'status', 'succeeded',
    'checked_count', v_checked,
    'breached_marked', v_breached,
    'escalations_created', v_escalations,
    'notifications_sent', v_notifs
  );
end;
$$;

-- Revoke direct execution of internal scheduler from public/anon/authenticated
revoke all on function public.run_sla_escalation_job(text) from public, anon, authenticated;

-- Admin-only manual trigger wrapper (callable from /admin/sla)
create or replace function public.admin_run_sla_check()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only municipal administrators can run SLA checks';
  end if;
  return public.run_sla_escalation_job('admin_manual');
end;
$$;

revoke all on function public.admin_run_sla_check() from public, anon;
grant execute on function public.admin_run_sla_check() to authenticated;

-- ---------------------------------------------------------------------
-- 8. Row Level Security & Explicit Least-Privilege Grants
-- ---------------------------------------------------------------------
alter table public.sla_rules       enable row level security;
alter table public.sla_escalations enable row level security;
alter table public.sla_job_runs    enable row level security;

drop policy if exists "SLA rules are public"         on public.sla_rules;
drop policy if exists "Admins manage SLA rules"      on public.sla_rules;
drop policy if exists "Admins read SLA escalations"  on public.sla_escalations;
drop policy if exists "Admins read SLA job runs"     on public.sla_job_runs;

create policy "SLA rules are public"
  on public.sla_rules for select using (true);

create policy "Admins manage SLA rules"
  on public.sla_rules for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins read SLA escalations"
  on public.sla_escalations for select to authenticated
  using (public.is_admin());

create policy "Admins read SLA job runs"
  on public.sla_job_runs for select to authenticated
  using (public.is_admin());

-- Strip any default privileges and grant least privilege
revoke all on table public.sla_rules       from public, anon, authenticated;
revoke all on table public.sla_escalations from public, anon, authenticated;
revoke all on table public.sla_job_runs    from public, anon, authenticated;
revoke all on function public.sla_rules_before_update() from public;
revoke all on function public.issues_before_insert()    from public;
revoke all on function public.issues_before_update()    from public;
revoke all on function public.notifications_before_update() from public;

grant select on table public.sla_rules to anon;
grant select, insert, update, delete on table public.sla_rules to authenticated;
grant select on table public.sla_escalations to authenticated;
grant select on table public.sla_job_runs    to authenticated;

-- ---------------------------------------------------------------------
-- 9. OPTIONAL: Supabase pg_cron Schedule (run after enabling pg_cron
--    in Supabase Dashboard -> Database -> Extensions -> pg_cron)
-- ---------------------------------------------------------------------
-- select cron.schedule(
--   'civitrack-sla-escalation',
--   '*/15 * * * *',
--   $$select public.run_sla_escalation_job('pg_cron');$$
-- );
