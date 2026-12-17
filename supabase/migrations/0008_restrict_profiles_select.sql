-- 0008_restrict_profiles_select.sql
-- Security Finding F1: Restrict public.profiles SELECT so authenticated users
-- can read only their own profile (admins retain full read access), and add a
-- minimal SECURITY DEFINER RPC scoped by the existing can_access_issue(uuid)
-- helper for displaying complaint-thread actors with server-side officer masking.
--
-- Does NOT modify can_access_issue(uuid), Storage policies, auth settings,
-- or any other table's RLS policies.

-- 1. Replace broad authenticated SELECT policy on public.profiles
-- Safe against RLS recursion because public.is_admin() is SECURITY DEFINER
-- with SET search_path = public (same pattern as "Admins update any profile"
-- in 0001_schema.sql).
drop policy if exists "Authenticated users read profiles" on public.profiles;
drop policy if exists "Users read own profile or admins read all" on public.profiles;

create policy "Users read own profile or admins read all"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

-- 2. Minimal actor-lookup RPC scoped strictly to an authorized complaint
create or replace function public.get_issue_actor_profiles(p_issue_id uuid)
returns table (
  id uuid,
  display_name text,
  role text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_viewer uuid := auth.uid();
  v_is_admin boolean;
begin
  if v_viewer is null or p_issue_id is null then
    return;
  end if;

  -- Reuse existing authorization check without modifying can_access_issue(uuid)
  if not public.can_access_issue(p_issue_id) then
    return;
  end if;

  v_is_admin := public.is_admin();

  return query
  with actor_ids as (
    select i.reporter_id as uid
    from public.issues i
    where i.id = p_issue_id
    union
    select c.user_id as uid
    from public.comments c
    where c.issue_id = p_issue_id
    union
    select sh.changed_by as uid
    from public.status_history sh
    where sh.issue_id = p_issue_id
      and sh.changed_by is not null
  )
  select
    p.id,
    case
      when p.role::text = 'officer' and not v_is_admin and p.id <> v_viewer
        then 'BMC Field Officer'
      else coalesce(
        nullif(btrim(p.full_name), ''),
        case p.role::text
          when 'admin' then 'BMC Admin'
          when 'officer' then 'BMC Field Officer'
          else 'Citizen'
        end
      )
    end as display_name,
    p.role::text as role
  from public.profiles p
  join actor_ids a on a.uid = p.id;
end;
$$;

revoke all on function public.get_issue_actor_profiles(uuid) from public, anon;
grant execute on function public.get_issue_actor_profiles(uuid) to authenticated;
