-- =====================================================================
-- CiviTrack: Citizen Feedback & Rating System (Migration 0005)
-- DO NOT auto-execute; run manually in Supabase Dashboard -> SQL Editor
-- AFTER:
--   1. 0001_schema.sql
--   2. 0002_lookup_data.sql
--   3. 0003_notifications.sql
--   4. 0004_department_officers.sql
--
-- Security & Integrity Guarantees:
--   - Exactly ONE feedback submission per complaint (UNIQUE on complaint_id).
--   - Rating strictly constrained between 1 and 5.
--   - Citizens can submit feedback ONLY for their own RESOLVED complaints.
--   - Citizens can read ONLY their own feedback; Admins can read all feedback.
--   - Anonymous users (`anon`) have ZERO access.
--   - Immutable once submitted (no UPDATE/DELETE grants or policies for clients).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Complaint Feedback Table
-- ---------------------------------------------------------------------
create table if not exists public.complaint_feedback (
  id           uuid primary key default gen_random_uuid(),
  complaint_id uuid not null unique references public.issues (id) on delete cascade,
  citizen_id   uuid not null references public.profiles (id) on delete cascade,
  rating       smallint not null check (rating between 1 and 5),
  comment      text check (comment is null or char_length(comment) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists complaint_feedback_citizen_idx
  on public.complaint_feedback (citizen_id, created_at desc);

create index if not exists complaint_feedback_rating_idx
  on public.complaint_feedback (rating, created_at desc);

create index if not exists complaint_feedback_created_idx
  on public.complaint_feedback (created_at desc);

-- ---------------------------------------------------------------------
-- 2. Integrity Trigger (enforces ownership, resolved status & timestamps)
--    Runs with invoker privileges (citizens & admins have SELECT on public.issues).
-- ---------------------------------------------------------------------
create or replace function public.complaint_feedback_before_insert()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_reporter_id uuid;
  v_status      public.issue_status;
begin
  if auth.uid() is not null then
    new.citizen_id := auth.uid();
    new.created_at := now();
    new.updated_at := now();
  else
    new.created_at := coalesce(new.created_at, now());
    new.updated_at := coalesce(new.updated_at, new.created_at);
  end if;

  if new.comment is not null then
    new.comment := nullif(trim(new.comment), '');
  end if;

  select i.reporter_id, i.status
    into v_reporter_id, v_status
  from public.issues i
  where i.id = new.complaint_id;

  if not found then
    raise exception 'Referenced complaint does not exist';
  end if;

  if v_reporter_id is distinct from new.citizen_id then
    raise exception 'Feedback can only be submitted by the citizen who filed the complaint';
  end if;

  if v_status <> 'resolved' then
    raise exception 'Feedback can only be submitted after the complaint is resolved';
  end if;

  return new;
end;
$$;

drop trigger if exists complaint_feedback_before_insert on public.complaint_feedback;
create trigger complaint_feedback_before_insert
  before insert on public.complaint_feedback
  for each row execute function public.complaint_feedback_before_insert();

-- ---------------------------------------------------------------------
-- 3. Row Level Security
-- ---------------------------------------------------------------------
alter table public.complaint_feedback enable row level security;

drop policy if exists "Citizens read own feedback"                       on public.complaint_feedback;
drop policy if exists "Admins read all feedback"                         on public.complaint_feedback;
drop policy if exists "Citizens submit feedback for own resolved issue"  on public.complaint_feedback;

create policy "Citizens read own feedback"
  on public.complaint_feedback for select to authenticated
  using (auth.uid() = citizen_id);

create policy "Admins read all feedback"
  on public.complaint_feedback for select to authenticated
  using (public.is_admin());

create policy "Citizens submit feedback for own resolved issue"
  on public.complaint_feedback for insert to authenticated
  with check (
    auth.uid() = citizen_id
    and exists (
      select 1
      from public.issues i
      where i.id = complaint_id
        and i.reporter_id = auth.uid()
        and i.status = 'resolved'
    )
  );

-- Note: No UPDATE or DELETE policies for clients — feedback is immutable once submitted.

-- ---------------------------------------------------------------------
-- 4. Explicit Least-Privilege API Grants (matches disabled auto-grant setting)
-- ---------------------------------------------------------------------
revoke all on table public.complaint_feedback from public, anon, authenticated;
revoke all on function public.complaint_feedback_before_insert() from public;

grant select, insert (complaint_id, citizen_id, rating, comment)
  on table public.complaint_feedback to authenticated;
