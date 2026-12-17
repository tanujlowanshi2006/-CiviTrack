-- =====================================================================
-- CiviTrack: database schema, security and storage (hardened)
-- Run this FIRST in Supabase Dashboard -> SQL Editor -> New query.
-- Safe to run once on a fresh project.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Enum types
-- ---------------------------------------------------------------------
create type public.user_role      as enum ('citizen', 'admin');
create type public.issue_status   as enum ('reported', 'acknowledged', 'in_progress', 'resolved', 'rejected');
create type public.issue_priority as enum ('low', 'medium', 'high', 'critical');

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------

-- One profile per auth user (created automatically by trigger below).
-- Note: email / phone stay in auth.users and are NEVER stored here.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 120),
  avatar_url  text check (avatar_url is null or (char_length(avatar_url) <= 500 and avatar_url ~ '^https?://')),
  role        public.user_role not null default 'citizen',
  created_at  timestamptz not null default now()
);

create table public.departments (
  id          serial primary key,
  name        text not null unique,
  description text
);

create table public.categories (
  id                     serial primary key,
  name                   text not null unique,
  slug                   text not null unique,
  icon                   text,              -- lucide icon name, e.g. 'construction'
  color                  text,              -- hex color used for map pins
  default_department_id  int references public.departments (id) on delete set null
);

create table public.issues (
  id             uuid primary key default gen_random_uuid(),
  reporter_id    uuid not null references public.profiles (id) on delete cascade,
  category_id    int  not null references public.categories (id),
  department_id  int  references public.departments (id) on delete set null,
  title          text not null check (char_length(title) between 5 and 120),
  description    text not null check (char_length(description) between 10 and 2000),
  photo_url      text check (
                   photo_url is null
                   or (
                     char_length(photo_url) <= 500
                     and photo_url !~ '\.\.'
                     and (
                       photo_url ~ '^https?://'
                       or photo_url ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$'
                     )
                   )
                 ),
  lat            double precision not null check (lat between -90 and 90),
  lng            double precision not null check (lng between -180 and 180),
  address        text check (address is null or char_length(address) <= 300),
  ward           text check (ward is null or char_length(ward) <= 100),  -- locality / ward, e.g. 'MP Nagar'
  status         public.issue_status   not null default 'reported',
  priority       public.issue_priority not null default 'medium',
  resolution_note      text check (resolution_note is null or char_length(resolution_note) <= 2000),
  resolution_photo_url text check (
                         resolution_photo_url is null
                         or (
                           char_length(resolution_photo_url) <= 500
                           and resolution_photo_url !~ '\.\.'
                           and (
                             resolution_photo_url ~ '^https?://'
                             or resolution_photo_url ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$'
                           )
                         )
                       ),
  upvote_count   int not null default 0 check (upvote_count >= 0),
  comment_count  int not null default 0 check (comment_count >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  resolved_at    timestamptz
);

create table public.status_history (
  id          uuid primary key default gen_random_uuid(),
  issue_id    uuid not null references public.issues (id) on delete cascade,
  old_status  public.issue_status,
  new_status  public.issue_status not null,
  note        text check (note is null or char_length(note) <= 1000),
  changed_by  uuid references public.profiles (id) on delete set null,
  changed_at  timestamptz not null default now()
);

create table public.comments (
  id          uuid primary key default gen_random_uuid(),
  issue_id    uuid not null references public.issues (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now()
);

create table public.upvotes (
  issue_id    uuid not null references public.issues (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (issue_id, user_id)
);

-- ---------------------------------------------------------------------
-- 3. Indexes
-- ---------------------------------------------------------------------
create index issues_status_idx         on public.issues (status);
create index issues_category_idx       on public.issues (category_id);
create index issues_reporter_idx       on public.issues (reporter_id);
create index issues_created_idx        on public.issues (created_at desc);
create index issues_location_idx       on public.issues (lat, lng);
create index status_history_issue_idx  on public.status_history (issue_id, changed_at);
create index comments_issue_idx        on public.comments (issue_id, created_at);

-- ---------------------------------------------------------------------
-- 4. Helper & profile protection functions
-- ---------------------------------------------------------------------

-- True when the currently logged-in user is an admin.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Create a profile automatically whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)), 120),
    case
      when (new.raw_user_meta_data ->> 'avatar_url') ~ '^https?://'
      then left(new.raw_user_meta_data ->> 'avatar_url', 500)
      else null
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Guard immutable & privileged columns on profiles:
-- 1) Primary key `id` and `created_at` are immutable across API requests.
-- 2) Only admins (or SQL Editor / service_role where auth.uid() is null) can change `role`.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.id is distinct from old.id then
      raise exception 'Profile id cannot be modified';
    end if;
    if new.created_at is distinct from old.created_at then
      raise exception 'Profile created_at cannot be modified';
    end if;
    if new.role is distinct from old.role and not public.is_admin() then
      raise exception 'Only admins can change roles';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------------------------------------------------------------------
-- 5. Issue, comment & upvote integrity triggers
-- ---------------------------------------------------------------------

-- On INSERT into issues:
-- Enforce clean initial state, zeroed counters, server timestamps, and no pre-filled resolution
-- for all client requests (both citizens and admins; SQL Editor / seed scripts where auth.uid() is null bypass).
create or replace function public.issues_before_insert()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_cat_dept int;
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
      -- Citizens cannot spoof reporter, status, priority, department, or resolution fields on insert
      new.reporter_id          := auth.uid();
      new.status               := 'reported';
      new.priority             := 'medium';
      new.department_id        := v_cat_dept;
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
    -- SQL Editor / seed_demo.sql (auth.uid() is null)
    if new.department_id is null then
      new.department_id := v_cat_dept;
    end if;
  end if;

  return new;
end;
$$;

create trigger issues_before_insert
  before insert on public.issues
  for each row execute function public.issues_before_insert();

-- On UPDATE of issues:
-- 1) Nobody via client API (neither citizens nor admins) can tamper with `id`, `reporter_id`,
--    `created_at`, `upvote_count`, `comment_count`, or manually forge `resolved_at`.
-- 2) Only counter triggers (which set transaction-local `civitrack.counter_bypass = 'on'`) can change counts.
-- 3) Non-admins cannot change `status`, `priority`, `department_id`, `resolution_note`, or `resolution_photo_url`;
--    if a citizen edits `category_id` while status = 'reported', `department_id` re-syncs automatically.
create or replace function public.issues_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_is_counter_trigger boolean := coalesce(current_setting('civitrack.counter_bypass', true), '') = 'on';
begin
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
    if not v_is_counter_trigger then
      if new.upvote_count is distinct from old.upvote_count
         or new.comment_count is distinct from old.comment_count then
        raise exception 'Issue counters are managed automatically and cannot be modified directly';
      end if;
    end if;

    -- If this update came strictly from the upvote/comment counter trigger, do not touch updated_at or other checks
    if v_is_counter_trigger then
      return new;
    end if;

    -- Admin-only operational fields check
    if not public.is_admin() then
      if new.status               is distinct from old.status
         or new.priority          is distinct from old.priority
         or new.department_id     is distinct from old.department_id
         or new.resolution_note   is distinct from old.resolution_note
         or new.resolution_photo_url is distinct from old.resolution_photo_url
         or new.resolved_at       is distinct from old.resolved_at then
        raise exception 'Only admins can change status, priority, department or resolution fields';
      end if;

      -- Re-route default department automatically if the reporter changes category while still `reported`
      if new.category_id is distinct from old.category_id then
        select default_department_id into new.department_id
        from public.categories where id = new.category_id;
      end if;
    end if;

    -- Server-authoritative resolved_at & updated_at timestamps (cannot be forged by client payload)
    new.updated_at := now();

    if new.status = 'resolved' and old.status is distinct from 'resolved' then
      new.resolved_at := now();
    elsif new.status is distinct from 'resolved' then
      new.resolved_at := null;
    else
      new.resolved_at := old.resolved_at;
    end if;
  end if;

  return new;
end;
$$;

create trigger issues_before_update
  before update on public.issues
  for each row execute function public.issues_before_update();

-- Prevent forged `created_at` on comments and upvotes
create or replace function public.enforce_insert_created_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.created_at := now();
  end if;
  return new;
end;
$$;

create trigger comments_enforce_created_at
  before insert on public.comments
  for each row execute function public.enforce_insert_created_at();

create trigger upvotes_enforce_created_at
  before insert on public.upvotes
  for each row execute function public.enforce_insert_created_at();

-- Write a status_history row on create and on every status change.
create or replace function public.issues_log_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.status_history (issue_id, old_status, new_status, note, changed_by)
    values (new.id, null, new.status, 'Issue reported', new.reporter_id);
  elsif new.status is distinct from old.status then
    insert into public.status_history (issue_id, old_status, new_status, note, changed_by)
    values (new.id, old.status, new.status,
            nullif(current_setting('civitrack.status_note', true), ''),
            auth.uid());
  end if;
  return new;
end;
$$;

create trigger issues_log_status
  after insert or update of status on public.issues
  for each row execute function public.issues_log_status();

-- Admin helper: change status + record a note in one call.
-- Usage from the app: supabase.rpc('update_issue_status', { p_issue_id, p_status, p_note })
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
begin
  if not public.is_admin() then
    raise exception 'Only admins can update status';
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
-- 6. Counter triggers (upvotes / comments)
--    Set transaction-local `civitrack.counter_bypass = 'on'` only around
--    the counter increment/decrement, then immediately reset it.
-- ---------------------------------------------------------------------
create or replace function public.bump_upvote_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('civitrack.counter_bypass', 'on', true);
  if tg_op = 'INSERT' then
    update public.issues set upvote_count = upvote_count + 1 where id = new.issue_id;
  else
    update public.issues set upvote_count = greatest(upvote_count - 1, 0) where id = old.issue_id;
  end if;
  perform set_config('civitrack.counter_bypass', '', true);
  return null;
end;
$$;

create trigger upvotes_count
  after insert or delete on public.upvotes
  for each row execute function public.bump_upvote_count();

create or replace function public.bump_comment_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('civitrack.counter_bypass', 'on', true);
  if tg_op = 'INSERT' then
    update public.issues set comment_count = comment_count + 1 where id = new.issue_id;
  else
    update public.issues set comment_count = greatest(comment_count - 1, 0) where id = old.issue_id;
  end if;
  perform set_config('civitrack.counter_bypass', '', true);
  return null;
end;
$$;

create trigger comments_count
  after insert or delete on public.comments
  for each row execute function public.bump_comment_count();

-- ---------------------------------------------------------------------
-- 7. Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.departments    enable row level security;
alter table public.categories     enable row level security;
alter table public.issues         enable row level security;
alter table public.status_history enable row level security;
alter table public.comments       enable row level security;
alter table public.upvotes        enable row level security;

-- profiles (restricted to authenticated users; anonymous visitors cannot enumerate citizens or roles)
create policy "Authenticated users read profiles" on public.profiles for select to authenticated
  using (true);
create policy "Users update own profile"          on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);
create policy "Admins update any profile"         on public.profiles for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- lookup tables
create policy "Departments are public"     on public.departments for select using (true);
create policy "Admins manage departments"  on public.departments for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Categories are public"      on public.categories  for select using (true);
create policy "Admins manage categories"   on public.categories  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- issues
create policy "Issues are public"          on public.issues for select using (true);
create policy "Logged-in users report"     on public.issues for insert to authenticated
  with check (auth.uid() = reporter_id);
create policy "Reporter edits while new"   on public.issues for update to authenticated
  using (auth.uid() = reporter_id and status = 'reported')
  with check (auth.uid() = reporter_id and status = 'reported');
create policy "Admins update issues"       on public.issues for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
create policy "Reporter deletes while new" on public.issues for delete to authenticated
  using (auth.uid() = reporter_id and status = 'reported');
create policy "Admins delete issues"       on public.issues for delete to authenticated
  using (public.is_admin());

-- status history (append-only via trigger; no insert/update/delete policies for clients)
create policy "History is public"          on public.status_history for select using (true);

-- comments (immutable once posted; authors or admins may delete)
create policy "Comments are public"        on public.comments for select using (true);
create policy "Logged-in users comment"    on public.comments for insert to authenticated
  with check (auth.uid() = user_id);
create policy "Authors delete comments"    on public.comments for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- upvotes
create policy "Upvotes are public"         on public.upvotes for select using (true);
create policy "Logged-in users upvote"     on public.upvotes for insert to authenticated
  with check (auth.uid() = user_id);
create policy "Users remove own upvote"    on public.upvotes for delete to authenticated
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- 8. Public stats view (used on landing page + admin dashboard)
-- ---------------------------------------------------------------------
create or replace view public.issue_stats
with (security_invoker = true) as
select
  count(*)                                                    as total,
  count(*) filter (where status in ('reported','acknowledged','in_progress')) as open,
  count(*) filter (where status = 'resolved')                 as resolved,
  count(*) filter (where status = 'rejected')                 as rejected,
  round(avg(extract(epoch from (resolved_at - created_at)) / 86400.0)
        filter (where resolved_at is not null)::numeric, 1)   as avg_resolution_days
from public.issues;

-- ---------------------------------------------------------------------
-- 9. Explicit Least-Privilege API Grants
--    Required when Supabase's "Grant API access to new tables automatically"
--    (default privileges for anon / authenticated) is disabled.
--    Every grant strictly mirrors the RLS policies above — zero excess rights.
-- ---------------------------------------------------------------------

-- Ensure schema & enum usage for API roles
grant usage on schema public to anon, authenticated;
grant usage on type public.user_role      to anon, authenticated;
grant usage on type public.issue_status   to anon, authenticated;
grant usage on type public.issue_priority to anon, authenticated;

-- First strip any accidental PUBLIC privileges on our tables, view, sequences & trigger functions
revoke all on table
  public.profiles,
  public.departments,
  public.categories,
  public.issues,
  public.status_history,
  public.comments,
  public.upvotes,
  public.issue_stats
from public, anon, authenticated;

revoke all on sequence
  public.departments_id_seq,
  public.categories_id_seq
from public, anon, authenticated;

revoke all on function public.handle_new_user()        from public;
revoke all on function public.protect_profile_fields() from public;
revoke all on function public.issues_before_insert()   from public;
revoke all on function public.issues_before_update()   from public;
revoke all on function public.enforce_insert_created_at() from public;
revoke all on function public.issues_log_status()      from public;
revoke all on function public.bump_upvote_count()      from public;
revoke all on function public.bump_comment_count()     from public;

-- anon: read-only access strictly to public civic data + issue_stats view
-- (NO access to `public.profiles`, preventing anonymous user/admin enumeration)
grant select on table
  public.departments,
  public.categories,
  public.issues,
  public.status_history,
  public.comments,
  public.upvotes,
  public.issue_stats
to anon;

-- authenticated: exact per-table verbs matching RLS policies
-- 1) profiles: created only by auth.users trigger, never inserted/deleted by clients
grant select, update (full_name, avatar_url, role) on table public.profiles to authenticated;

-- 2) departments & categories: public read; admin CRUD enforced by RLS + serial sequences for admin inserts
grant select, insert, update, delete on table public.departments to authenticated;
grant select, insert, update, delete on table public.categories  to authenticated;
grant usage, select on sequence public.departments_id_seq to authenticated;
grant usage, select on sequence public.categories_id_seq  to authenticated;

-- 3) issues: read, report, edit/admin-manage, withdraw/admin-delete (triggers + RLS guard columns/rows)
grant select, insert, update, delete on table public.issues to authenticated;

-- 4) status_history: strictly read-only for clients (populated only by SECURITY DEFINER trigger)
grant select on table public.status_history to authenticated;

-- 5) comments & upvotes: immutable once created (no UPDATE policy -> no UPDATE grant)
grant select, insert, delete on table public.comments to authenticated;
grant select, insert, delete on table public.upvotes  to authenticated;

-- 6) issue_stats view (`security_invoker = true`, backed by SELECT on public.issues)
grant select on table public.issue_stats to authenticated;

-- ---------------------------------------------------------------------
-- 10. Private Storage Bucket for Evidence Photos
--     - `public = false`: direct `/object/public/...` URLs are disabled.
--     - Files are stored as object paths: `<user-id>/<filename>.(jpg|jpeg|png|webp)`.
--     - Only the photo owner (`auth.uid()`) and authorized admins (`public.is_admin()`)
--       can read/sign photo URLs via `createSignedUrl(...)`.
--     - Authenticated users can upload ONLY into their own `<auth.uid()>/` folder.
--     - No UPDATE policy is granted (prevents overwriting submitted evidence).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('issue-photos', 'issue-photos', false, 5242880,  -- 5 MB, PRIVATE bucket
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public             = false,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- SELECT: required for `createSignedUrl()` / `createSignedUrls()` and authorized downloads.
-- Strictly limited to the uploading citizen (`<auth.uid()>/...`) or a municipal admin.
create policy "Owners and admins view photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'issue-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

-- INSERT: authenticated users can upload images only inside their own `<auth.uid()>/` folder.
create policy "Users upload image to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'issue-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and array_length(storage.foldername(name), 1) = 1
    and name !~ '\.\.'
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  );

-- DELETE: photo owner or admin can remove an object.
create policy "Users delete own photos or admins delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'issue-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );
