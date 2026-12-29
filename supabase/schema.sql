-- ============================================================
-- Loma Linda Running Club — Supabase schema
-- Paste this entire file into the Supabase SQL Editor and press Run:
-- https://supabase.com/dashboard/project/vqzjflidwgbmylcakhxp/sql/new
-- (then run supabase/seed.sql the same way)
-- Safe to run more than once.
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------
-- 1. Tables
-- ------------------------------------------------------------
create table if not exists public.members (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  password_hash text not null,
  role          text not null default 'member' check (role in ('coach', 'member')),
  gender        text not null default 'female' check (gender in ('female', 'male')),
  variant       int  not null default 1 check (variant between 1 and 3),
  hair          text not null default 'long-wavy',
  top_color     text not null default '#e53935',
  pants_color   text not null default '#1c1c1e',
  bg_color      text not null default '#ffffff',
  is_live       boolean not null default false,
  live_since    timestamptz,
  is_group_run_admin boolean not null default false,
  created_at    timestamptz not null default now()
);
create unique index if not exists members_name_lower_idx on public.members (lower(name));
-- v21: Coach can delegate Group Runs management to any member.
alter table public.members add column if not exists is_group_run_admin boolean not null default false;

create table if not exists public.runs (
  id            uuid primary key default gen_random_uuid(),
  member_id     uuid not null references public.members(id) on delete cascade,
  distance_mi   numeric(7, 2) not null check (distance_mi > 0),
  duration_sec  int  not null default 0 check (duration_sec >= 0),
  run_date      date not null default current_date,
  note          text not null default '',
  tags          text[] not null default '{}',
  elevation_ft  int,
  calories      int,
  heart_rate    int,
  photo_url     text,
  created_at    timestamptz not null default now()
);
create index if not exists runs_member_idx on public.runs (member_id);
create index if not exists runs_date_idx on public.runs (run_date desc);

create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  author_id  uuid not null references public.members(id) on delete cascade,
  text       text not null,
  pinned     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.announcements add column if not exists pinned boolean not null default false;
alter table public.announcements add column if not exists updated_at timestamptz not null default now();

-- Ads / sponsor banners shown in the app (managed by the Coach / Admin)
create table if not exists public.ads (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text not null default '',
  cta_label   text not null default '',
  link_url    text not null default '',
  image_url   text not null default '',
  placement   text not null default 'home_top' check (placement in ('home_top', 'home_feed', 'program')),
  is_active   boolean not null default true,
  created_by  uuid references public.members(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ads_placement_idx on public.ads (placement, is_active);

create table if not exists public.reactions (
  run_id     uuid not null references public.runs(id) on delete cascade,
  member_id  uuid not null references public.members(id) on delete cascade,
  emoji      text not null,
  created_at timestamptz not null default now(),
  primary key (run_id, member_id, emoji)
);

create table if not exists public.comments (
  id         uuid primary key default gen_random_uuid(),
  run_id     uuid not null references public.runs(id) on delete cascade,
  member_id  uuid not null references public.members(id) on delete cascade,
  text       text not null,
  created_at timestamptz not null default now()
);
create index if not exists comments_run_idx on public.comments (run_id);

-- Race-prep notes written by the Coach (Program tab → OC Half Marathon schedule).
-- id is the milestone key: build_7_9, build_10_plus, taper_no_carb,
-- carb_load, bib_pickup, race_day.
create table if not exists public.program_notes (
  id         text primary key,
  content    text not null default '',
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

-- Weekly attendance RSVP (Regular Run / LSD). session_key = 'regular:YYYY-MM-DD'
-- or 'lsd:YYYY-MM-DD' (America/Los_Angeles calendar date).
create table if not exists public.session_rsvps (
  session_key text not null,
  member_id   uuid not null references public.members(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (session_key, member_id)
);
create index if not exists session_rsvps_key_idx on public.session_rsvps (session_key);

-- Coach-only per-session status (Canceled + reason).
create table if not exists public.session_status (
  session_key text primary key,
  is_canceled boolean not null default false,
  reason      text not null default '',
  updated_by  text not null default '',
  updated_at  timestamptz not null default now()
);

-- Group Runs (Team Ranking → 그룹런 / Group Runs tab). Photos are compressed
-- JPEG data URLs kept inside jsonb (1–5 per run) so no extra Storage bucket is needed.
-- reactions: { "👏": [member_id, ...] } · comments: [{ id, member_id, author_name, text, created_at }]
create table if not exists public.group_runs (
  id           uuid primary key default gen_random_uuid(),
  run_date     date not null,
  run_type     text not null default 'Regular Run',
  title        text,
  distance_mi  numeric(6, 2),
  duration_sec integer,
  location     text,
  notes        text,
  photos       jsonb not null default '[]'::jsonb,
  attendee_ids text[] not null default '{}'::text[],
  guest_names  text[] not null default '{}'::text[],
  reactions    jsonb not null default '{}'::jsonb,
  comments     jsonb not null default '[]'::jsonb,
  created_by   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists group_runs_date_idx on public.group_runs (run_date desc, created_at desc);
-- v24: emoji reactions + comments live on the group run row itself.
alter table public.group_runs add column if not exists reactions jsonb not null default '{}'::jsonb;
alter table public.group_runs add column if not exists comments  jsonb not null default '[]'::jsonb;

-- ------------------------------------------------------------
-- 2. Row Level Security (lightweight club app — no Supabase Auth)
--    The site is shared inside the club; members sign in with
--    name + password handled by the SECURITY DEFINER functions below.
-- ------------------------------------------------------------
alter table public.members       enable row level security;
alter table public.runs          enable row level security;
alter table public.announcements enable row level security;
alter table public.reactions     enable row level security;
alter table public.comments      enable row level security;
alter table public.ads           enable row level security;
alter table public.program_notes enable row level security;
alter table public.session_rsvps  enable row level security;
alter table public.session_status enable row level security;
alter table public.group_runs        enable row level security;

drop policy if exists "llrc members read"   on public.members;
drop policy if exists "llrc members update" on public.members;
drop policy if exists "llrc members delete" on public.members;
create policy "llrc members read"   on public.members for select using (true);
create policy "llrc members update" on public.members for update using (true) with check (true);
create policy "llrc members delete" on public.members for delete using (true);

drop policy if exists "llrc runs all" on public.runs;
create policy "llrc runs all" on public.runs for all using (true) with check (true);

drop policy if exists "llrc announcements all" on public.announcements;
create policy "llrc announcements all" on public.announcements for all using (true) with check (true);

drop policy if exists "llrc reactions all" on public.reactions;
create policy "llrc reactions all" on public.reactions for all using (true) with check (true);

drop policy if exists "llrc comments all" on public.comments;
create policy "llrc comments all" on public.comments for all using (true) with check (true);

drop policy if exists "llrc ads all" on public.ads;
create policy "llrc ads all" on public.ads for all using (true) with check (true);

drop policy if exists "llrc program notes all" on public.program_notes;
create policy "llrc program notes all" on public.program_notes for all using (true) with check (true);

drop policy if exists "llrc session rsvps all" on public.session_rsvps;
create policy "llrc session rsvps all" on public.session_rsvps for all using (true) with check (true);

drop policy if exists "llrc session status all" on public.session_status;
create policy "llrc session status all" on public.session_status for all using (true) with check (true);

drop policy if exists "llrc group runs all" on public.group_runs;
create policy "llrc group runs all" on public.group_runs for all using (true) with check (true);

-- Table privileges: members.password_hash must never be readable by the browser.
revoke all on public.members from anon, authenticated;
grant select (id, name, role, gender, variant, hair, top_color, pants_color, bg_color, is_live, live_since, is_group_run_admin, created_at)
  on public.members to anon, authenticated;
grant update (name, role, gender, variant, hair, top_color, pants_color, bg_color, is_live, live_since, is_group_run_admin)
  on public.members to anon, authenticated;
grant delete on public.members to anon, authenticated;

grant select, insert, update, delete on public.runs          to anon, authenticated;
grant select, insert, update, delete on public.announcements to anon, authenticated;
grant select, insert, delete         on public.reactions     to anon, authenticated;
grant select, insert, delete         on public.comments      to anon, authenticated;
grant select, insert, update, delete on public.ads           to anon, authenticated;
grant select, insert, update, delete on public.program_notes to anon, authenticated;
grant select, insert, delete         on public.session_rsvps  to anon, authenticated;
grant select, insert, update, delete on public.session_status to anon, authenticated;
grant select, insert, update, delete on public.group_runs    to anon, authenticated;

-- ------------------------------------------------------------
-- 3. Safe member JSON (never exposes password_hash)
-- ------------------------------------------------------------
create or replace function public.member_json(m public.members)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', m.id, 'name', m.name, 'role', m.role, 'gender', m.gender,
    'variant', m.variant, 'hair', m.hair, 'top_color', m.top_color,
    'pants_color', m.pants_color, 'bg_color', m.bg_color,
    'is_live', m.is_live, 'live_since', m.live_since,
    'is_group_run_admin', m.is_group_run_admin, 'created_at', m.created_at
  );
$$;

-- ------------------------------------------------------------
-- 4. Auth + account RPCs
-- ------------------------------------------------------------
create or replace function public.join_member(p_name text, p_password text, p_profile jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  m public.members;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if length(v_name) < 1 then raise exception 'name_required'; end if;
  if length(coalesce(p_password, '')) < 4 then raise exception 'password_too_short'; end if;
  if exists (select 1 from public.members where lower(name) = lower(v_name)) then
    raise exception 'name_taken';
  end if;

  insert into public.members (name, password_hash, role, gender, variant, hair, top_color, pants_color, bg_color)
  values (
    v_name,
    crypt(p_password, gen_salt('bf')),
    'member',
    case when coalesce(p_profile->>'gender', 'female') = 'male' then 'male' else 'female' end,
    least(3, greatest(1, coalesce((p_profile->>'variant')::int, 1))),
    coalesce(nullif(p_profile->>'hair', ''), 'long-wavy'),
    coalesce(nullif(p_profile->>'top_color', ''), '#e53935'),
    coalesce(nullif(p_profile->>'pants_color', ''), '#1c1c1e'),
    coalesce(nullif(p_profile->>'bg_color', ''), '#ffffff')
  )
  returning * into m;

  return public.member_json(m);
exception when unique_violation then
  raise exception 'name_taken';
end;
$$;

create or replace function public.login_member(p_name text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  m public.members;
begin
  select * into m from public.members
   where lower(name) = lower(btrim(coalesce(p_name, '')))
   limit 1;
  if not found then return null; end if;
  if m.password_hash = crypt(coalesce(p_password, ''), m.password_hash) then
    return public.member_json(m);
  end if;
  return null;
end;
$$;

create or replace function public.change_password(p_member_id uuid, p_current text, p_new text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  m public.members;
begin
  if length(coalesce(p_new, '')) < 4 then raise exception 'password_too_short'; end if;
  select * into m from public.members where id = p_member_id;
  if not found then return false; end if;
  if m.password_hash <> crypt(coalesce(p_current, ''), m.password_hash) then return false; end if;
  update public.members
     set password_hash = crypt(p_new, gen_salt('bf'))
   where id = p_member_id;
  return true;
end;
$$;

create or replace function public.reset_password(p_actor_id uuid, p_member_id uuid, p_new text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  a public.members;
begin
  if length(coalesce(p_new, '')) < 4 then raise exception 'password_too_short'; end if;
  select * into a from public.members where id = p_actor_id;
  if not found or a.role <> 'coach' then return false; end if;
  update public.members
     set password_hash = crypt(p_new, gen_salt('bf'))
   where id = p_member_id;
  return found;
end;
$$;

create or replace function public.set_member_role(p_actor_id uuid, p_member_id uuid, p_role text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  a public.members;
begin
  if p_actor_id = p_member_id then return false; end if;
  if p_role not in ('coach', 'member') then return false; end if;
  select * into a from public.members where id = p_actor_id;
  if not found or a.role <> 'coach' then return false; end if;
  update public.members set role = p_role where id = p_member_id;
  return found;
end;
$$;

create or replace function public.delete_member(p_actor_id uuid, p_member_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  a public.members;
begin
  if p_actor_id = p_member_id then return false; end if;
  select * into a from public.members where id = p_actor_id;
  if not found or a.role <> 'coach' then return false; end if;
  delete from public.members where id = p_member_id and role <> 'coach';
  return found;
end;
$$;

grant execute on function public.join_member(text, text, jsonb)      to anon, authenticated;
grant execute on function public.login_member(text, text)           to anon, authenticated;
grant execute on function public.change_password(uuid, text, text)  to anon, authenticated;
grant execute on function public.reset_password(uuid, uuid, text)   to anon, authenticated;
grant execute on function public.set_member_role(uuid, uuid, text)  to anon, authenticated;
grant execute on function public.delete_member(uuid, uuid)          to anon, authenticated;

-- ------------------------------------------------------------
-- 5. Storage bucket for workout photos
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('run-photos', 'run-photos', true)
on conflict (id) do update set public = true;

drop policy if exists "llrc run photos read"   on storage.objects;
drop policy if exists "llrc run photos upload" on storage.objects;
drop policy if exists "llrc run photos delete" on storage.objects;
create policy "llrc run photos read" on storage.objects
  for select using (bucket_id = 'run-photos');
create policy "llrc run photos upload" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'run-photos');
create policy "llrc run photos delete" on storage.objects
  for delete to anon, authenticated using (bucket_id = 'run-photos');

-- Ask PostgREST to pick up the new tables/functions immediately.
notify pgrst, 'reload schema';
