-- =====================================================================
-- CiviTrack: Citizen Notification System (Migration 0003)
-- Run this in Supabase Dashboard -> SQL Editor -> New query.
--
-- Why this SQL is needed:
--   1. Stores per-user read/unread state (`is_read`, `read_at`) for each
--      complaint status change, linked to `issues` and `status_history`.
--   2. Automatically creates a notification via an AFTER INSERT trigger
--      on `public.status_history` whenever an issue's status changes
--      (`old_status is not null and new_status is distinct from old_status`).
--   3. Enforces strict Row Level Security + least-privilege grants so
--      citizens can ONLY view and mark-as-read their own notifications.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Notifications table
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  issue_id          uuid not null references public.issues (id) on delete cascade,
  status_history_id uuid references public.status_history (id) on delete set null,
  old_status        public.issue_status,
  new_status        public.issue_status not null,
  note              text check (note is null or char_length(note) <= 1000),
  is_read           boolean not null default false,
  read_at           timestamptz,
  created_at        timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id)
  where is_read = false;

create unique index if not exists notifications_status_history_uniq
  on public.notifications (status_history_id)
  where status_history_id is not null;

-- ---------------------------------------------------------------------
-- 2. Trigger: automatically notify the reporting citizen on status change
-- ---------------------------------------------------------------------
create or replace function public.notify_on_status_history_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reporter_id uuid;
begin
  -- Only notify on actual status transitions (skip initial 'reported' filing where old_status is null)
  if new.old_status is null or new.new_status is not distinct from new.old_status then
    return new;
  end if;

  select reporter_id into v_reporter_id
  from public.issues
  where id = new.issue_id;

  if v_reporter_id is not null then
    insert into public.notifications (
      user_id,
      issue_id,
      status_history_id,
      old_status,
      new_status,
      note,
      is_read,
      created_at
    )
    values (
      v_reporter_id,
      new.issue_id,
      new.id,
      new.old_status,
      new.new_status,
      new.note,
      false,
      new.changed_at
    )
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists status_history_create_notification on public.status_history;
create trigger status_history_create_notification
  after insert on public.status_history
  for each row execute function public.notify_on_status_history_insert();

-- Guard immutable columns on notifications when users mark them read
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

drop trigger if exists notifications_before_update on public.notifications;
create trigger notifications_before_update
  before update on public.notifications
  for each row execute function public.notifications_before_update();

-- ---------------------------------------------------------------------
-- 3. Row Level Security (users can ONLY access their own notifications)
-- ---------------------------------------------------------------------
alter table public.notifications enable row level security;

drop policy if exists "Users read own notifications"   on public.notifications;
drop policy if exists "Users update own notifications" on public.notifications;

create policy "Users read own notifications"
  on public.notifications for select to authenticated
  using (auth.uid() = user_id);

create policy "Users update own notifications"
  on public.notifications for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Note: No INSERT or DELETE policy for clients — notifications are created
-- exclusively by the `status_history_create_notification` SECURITY DEFINER trigger.

-- ---------------------------------------------------------------------
-- 4. Least-Privilege API Grants (matches disabled auto-grant setting)
-- ---------------------------------------------------------------------
revoke all on table public.notifications from public, anon, authenticated;
revoke all on function public.notify_on_status_history_insert() from public;
revoke all on function public.notifications_before_update()     from public;

grant select, update (is_read, read_at) on table public.notifications to authenticated;

-- ---------------------------------------------------------------------
-- 5. Backfill notifications for any existing status changes already in status_history
-- ---------------------------------------------------------------------
insert into public.notifications (
  user_id,
  issue_id,
  status_history_id,
  old_status,
  new_status,
  note,
  is_read,
  created_at
)
select
  i.reporter_id,
  sh.issue_id,
  sh.id,
  sh.old_status,
  sh.new_status,
  sh.note,
  false,
  sh.changed_at
from public.status_history sh
join public.issues i on i.id = sh.issue_id
where sh.old_status is not null
  and sh.new_status is distinct from sh.old_status
on conflict do nothing;
