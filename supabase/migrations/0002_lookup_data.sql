-- =====================================================================
-- CiviTrack: lookup data (departments + categories)
-- Run this SECOND, after 0001_schema.sql.
-- Departments are modelled on Bhopal Municipal Corporation (BMC).
-- =====================================================================

insert into public.departments (name, description) values
  ('Roads & PWD',                  'Potholes, damaged roads, footpaths, speed breakers'),
  ('Sanitation & Solid Waste',     'Garbage collection, overflowing bins, illegal dumping, street sweeping'),
  ('Street Lighting',              'Non-working or damaged street lights, exposed wiring'),
  ('Water Supply',                 'Pipeline leaks, no water supply, contaminated water'),
  ('Drainage & Sewerage',          'Blocked drains, sewage overflow, waterlogging'),
  ('Parks & Gardens',              'Park maintenance, fallen trees, encroachment on green areas'),
  ('Traffic & Encroachment',       'Illegal parking, encroachment on roads, broken signals')
on conflict (name) do nothing;

insert into public.categories (name, slug, icon, color, default_department_id) values
  ('Pothole / Road Damage',  'pothole',       'construction',   '#f97316', (select id from public.departments where name = 'Roads & PWD')),
  ('Garbage / Waste',        'garbage',       'trash-2',        '#84cc16', (select id from public.departments where name = 'Sanitation & Solid Waste')),
  ('Street Light',           'streetlight',   'lightbulb',      '#eab308', (select id from public.departments where name = 'Street Lighting')),
  ('Water Leakage / Supply', 'water',         'droplets',       '#0ea5e9', (select id from public.departments where name = 'Water Supply')),
  ('Drainage / Sewage',      'drainage',      'waves',          '#8b5cf6', (select id from public.departments where name = 'Drainage & Sewerage')),
  ('Fallen Tree / Park',     'park',          'trees',          '#22c55e', (select id from public.departments where name = 'Parks & Gardens')),
  ('Encroachment / Traffic', 'encroachment',  'traffic-cone',   '#ef4444', (select id from public.departments where name = 'Traffic & Encroachment')),
  ('Other',                  'other',         'circle-help',    '#64748b', null)
on conflict (slug) do nothing;
