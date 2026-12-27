-- ============================================================
-- Loma Linda Running Club — seed data
-- Run AFTER supabase/schema.sql, in the same SQL Editor:
-- https://supabase.com/dashboard/project/vqzjflidwgbmylcakhxp/sql/new
--
-- Every seeded member's password is: 1234
-- (change passwords from My Stat → Password for a new device after launch)
-- Safe to run more than once.
-- ============================================================

insert into public.members (id, name, password_hash, role, gender, variant, hair, top_color, pants_color, bg_color, created_at)
values
  ('a0000000-0000-4000-8000-000000000001', 'Tom Hong',
   extensions.crypt('1234', extensions.gen_salt('bf')),
   'coach', 'male', 1, 'side-pompadour', '#1c1c1e', '#1c1c1e', '#e5e7eb', '2026-12-01T08:00:00-08:00'),

  ('a0000000-0000-4000-8000-000000000002', 'Gina Kim',
   extensions.crypt('1234', extensions.gen_salt('bf')),
   'member', 'female', 3, 'low-ponytail', '#ff9d85', '#1c1c1e', '#fde2e4', '2026-12-01T08:05:00-08:00'),

  ('a0000000-0000-4000-8000-000000000003', 'Ahram Cho',
   extensions.crypt('1234', extensions.gen_salt('bf')),
   'member', 'male', 1, 'side-pompadour', '#1e3a5f', '#1c1c1e', '#d6ecff', '2026-12-01T08:10:00-08:00'),

  ('a0000000-0000-4000-8000-000000000004', 'Deborah Kim',
   extensions.crypt('1234', extensions.gen_salt('bf')),
   'member', 'female', 3, 'low-ponytail', '#9dc9a1', '#1c1c1e', '#e4d6ff', '2026-12-01T08:15:00-08:00')
on conflict do nothing;

insert into public.runs (id, member_id, distance_mi, duration_sec, run_date, note, tags, elevation_ft, calories, heart_rate, photo_url, created_at)
values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   8.0, 6987, '2026-12-27', 'Refreshed', '{}', 226, 892, 133, null, '2026-12-27T14:10:00-08:00'),

  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002',
   8.0, 7071, '2026-12-27', 'That was tough', '{}', null, null, null, null, '2026-12-27T14:25:00-08:00')
on conflict do nothing;

-- One optional INACTIVE sample sponsor banner (turn it on / edit it in
-- My Stat → Admin panel → Ads & Banners, or delete it).
insert into public.ads (id, title, description, cta_label, link_url, image_url, placement, is_active, created_by, created_at, updated_at)
values (
  'c0000000-0000-4000-8000-000000000001',
  'Sample sponsor banner',
  'Turn this on from My Stat → Admin panel → Ads & Banners, or edit it for a real sponsor.',
  'Learn more',
  '',
  '',
  'home_top',
  false,
  'a0000000-0000-4000-8000-000000000001',
  '2026-12-27T12:00:00-08:00',
  '2026-12-27T12:00:00-08:00'
)
on conflict do nothing;

notify pgrst, 'reload schema';
