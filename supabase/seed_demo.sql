-- =====================================================================
-- CiviTrack: OPTIONAL demo data for Bhopal
-- Run this LAST, after you have signed up at least one user in the app
-- (ideally your admin account). All demo issues are attributed to the
-- first admin, or to the oldest user if there is no admin yet.
--
-- To remove the demo data later:
--   delete from public.issues where title like '[Demo]%';
-- =====================================================================

do $$
declare
  v_reporter uuid;
  v_admin    uuid;
  r          record;
  v_issue    uuid;
  v_created  timestamptz;
  v_resolved timestamptz;
begin
  select id into v_admin from public.profiles where role = 'admin' order by created_at limit 1;
  select coalesce(v_admin, (select id from public.profiles order by created_at limit 1)) into v_reporter;

  if v_reporter is null then
    raise exception 'No users found. Sign up in the app first, then re-run this script.';
  end if;

  -- Skip the auto-logging trigger so we can write a realistic, back-dated timeline.
  alter table public.issues disable trigger issues_log_status;

  for r in
    select * from (values
      -- title, description, category slug, ward, address, lat, lng, status, priority, days ago, days to resolve, upvotes
      ('Large pothole near MP Nagar Zone 1 crossing', 'Deep pothole in the middle lane near Jyoti Talkies square. Two-wheelers are skidding, especially at night.', 'pothole', 'MP Nagar', 'Zone 1, MP Nagar, Bhopal', 23.2332, 77.4343, 'in_progress', 'high', 9, null, 34),
      ('Garbage not collected for a week', 'Garbage bins outside E-7 Arera Colony market are overflowing; stray animals are spreading waste on the road.', 'garbage', 'Arera Colony', 'E-7, Arera Colony, Bhopal', 23.2120, 77.4300, 'acknowledged', 'medium', 4, null, 21),
      ('Street lights off on Link Road No. 1', 'Around 6 consecutive street lights are not working between Board Office and Habibganj. Very unsafe for pedestrians.', 'streetlight', 'Habibganj', 'Link Road No. 1, Bhopal', 23.2230, 77.4380, 'resolved', 'high', 15, 5, 48),
      ('Water pipeline leak in New Market', 'Clean drinking water is leaking continuously from a burst pipeline near the New Market parking entrance.', 'water', 'New Market', 'TT Nagar, New Market, Bhopal', 23.2335, 77.4005, 'reported', 'high', 1, null, 12),
      ('Sewage overflowing on Kolar Road', 'Manhole near Kolar Road petrol pump overflowing for 3 days. Foul smell and dirty water on the road.', 'drainage', 'Kolar Road', 'Kolar Road, near Chunabhatti, Bhopal', 23.1780, 77.4150, 'in_progress', 'critical', 6, null, 56),
      ('Broken road surface in BHEL Piplani', 'Road from Piplani petrol pump to Govindpura has broken surface with loose gravel all along.', 'pothole', 'BHEL', 'Piplani, BHEL, Bhopal', 23.2490, 77.4700, 'acknowledged', 'medium', 7, null, 17),
      ('Fallen tree blocking lane in Shahpura', 'A large tree fell after last night''s storm and is blocking half of the lane near Shahpura lake.', 'park', 'Shahpura', 'Shahpura Lake Road, Bhopal', 23.1950, 77.4250, 'resolved', 'high', 20, 2, 25),
      ('Illegal dumping near Bairagarh bus stand', 'Construction debris and household waste dumped on the roadside near Bairagarh bus stand.', 'garbage', 'Bairagarh', 'Bairagarh (Sant Hirdaram Nagar), Bhopal', 23.2700, 77.3400, 'reported', 'medium', 2, null, 8),
      ('Waterlogging in Lalghati after rain', 'Every rain causes knee-deep water near Lalghati square because the drain is choked.', 'drainage', 'Lalghati', 'Lalghati Square, Bhopal', 23.2780, 77.3780, 'resolved', 'high', 30, 10, 39),
      ('Street light pole damaged in Indrapuri', 'Light pole bent after a truck hit it; wires are exposed at the base.', 'streetlight', 'Indrapuri', 'Sector C, Indrapuri, Bhopal', 23.2550, 77.4600, 'in_progress', 'critical', 3, null, 19),
      ('Encroachment on footpath in Chowk Bazaar', 'Shops have extended onto the footpath, forcing pedestrians to walk on the road.', 'encroachment', 'Old City', 'Chowk Bazaar, Old Bhopal', 23.2620, 77.4000, 'rejected', 'low', 12, null, 6),
      ('Potholes on VIP Road near Upper Lake', 'Multiple small potholes forming on VIP Road near Boat Club, dangerous at high speed.', 'pothole', 'Upper Lake', 'VIP Road, Shyamla Hills, Bhopal', 23.2570, 77.3830, 'resolved', 'medium', 25, 8, 30),
      ('No water supply in Karond for 2 days', 'Residents of Karond have not received municipal water supply for 2 days.', 'water', 'Karond', 'Karond, Bhopal', 23.3000, 77.4100, 'acknowledged', 'high', 2, null, 44),
      ('Garbage burning near Ayodhya Bypass', 'Waste is being burnt in the open every evening, causing smoke in nearby colonies.', 'garbage', 'Ayodhya Bypass', 'Ayodhya Bypass Road, Bhopal', 23.2800, 77.4650, 'reported', 'medium', 1, null, 9),
      ('Damaged speed breaker on Hoshangabad Road', 'Speed breaker near Misrod is broken with sharp edges exposed.', 'pothole', 'Misrod', 'Hoshangabad Road, Misrod, Bhopal', 23.1750, 77.4700, 'reported', 'low', 3, null, 4),
      ('Illegal parking at 10 Number Market', 'Cars parked in double rows block the main road every evening.', 'encroachment', '10 Number Market', '10 Number Market, Arera Colony, Bhopal', 23.2150, 77.4310, 'acknowledged', 'low', 5, null, 15),
      ('Open drain near Bittan Market', 'Drain cover missing, a child nearly fell in yesterday.', 'drainage', 'Bittan Market', 'Bittan Market, E-5, Bhopal', 23.2050, 77.4250, 'resolved', 'critical', 10, 1, 27),
      ('Park lights and benches broken in Jahangirabad', 'Community park lights are not working and most benches are broken.', 'park', 'Jahangirabad', 'Jahangirabad, Bhopal', 23.2480, 77.4120, 'reported', 'low', 6, null, 5)
    ) as t(title, description, slug, ward, address, lat, lng, status, priority, days_ago, resolve_days, upvotes)
  loop
    v_created  := now() - make_interval(days => r.days_ago) - make_interval(hours => (random() * 10)::int);
    v_resolved := case when r.status = 'resolved' then v_created + make_interval(days => r.resolve_days) end;

    insert into public.issues
      (reporter_id, category_id, title, description, lat, lng, address, ward,
       status, priority, upvote_count, created_at, updated_at, resolved_at, resolution_note)
    values
      (v_reporter,
       (select id from public.categories where slug = r.slug),
       '[Demo] ' || r.title, r.description, r.lat, r.lng, r.address, r.ward,
       r.status::public.issue_status, r.priority::public.issue_priority, r.upvotes,
       v_created, coalesce(v_resolved, v_created), v_resolved,
       case when r.status = 'resolved' then 'Work completed by field team and verified on site.' end)
    returning id into v_issue;

    -- Back-dated timeline
    insert into public.status_history (issue_id, old_status, new_status, note, changed_by, changed_at)
    values (v_issue, null, 'reported', 'Issue reported', v_reporter, v_created);

    if r.status = 'rejected' then
      insert into public.status_history (issue_id, old_status, new_status, note, changed_by, changed_at)
      values (v_issue, 'reported', 'rejected', 'Outside municipal jurisdiction; forwarded to the concerned authority.', v_admin, v_created + interval '1 day');
    end if;

    if r.status in ('acknowledged', 'in_progress', 'resolved') then
      insert into public.status_history (issue_id, old_status, new_status, note, changed_by, changed_at)
      values (v_issue, 'reported', 'acknowledged', 'Complaint verified and assigned to department.', v_admin, v_created + interval '6 hours');
    end if;

    if r.status in ('in_progress', 'resolved') then
      insert into public.status_history (issue_id, old_status, new_status, note, changed_by, changed_at)
      values (v_issue, 'acknowledged', 'in_progress', 'Field team dispatched.', v_admin, v_created + interval '1 day');
    end if;

    if r.status = 'resolved' then
      insert into public.status_history (issue_id, old_status, new_status, note, changed_by, changed_at)
      values (v_issue, 'in_progress', 'resolved', 'Work completed by field team and verified on site.', v_admin, v_resolved);
    end if;
  end loop;

  alter table public.issues enable trigger issues_log_status;
end;
$$;
