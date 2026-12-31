-- 0090: a private iCalendar subscription for each member. The token is stored
-- only as a SHA-256 hash. Turn on with KIAROS_CALENDAR_FEED=true.
begin;

create table if not exists public.calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.user_profiles(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  enabled boolean not null default true,
  include_personal_transits boolean not null default true,
  include_moons boolean not null default true,
  include_eclipses_stations boolean not null default true,
  include_rest_weeks boolean not null default true,
  include_planner_items boolean not null default false,
  include_reminders boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rotated_at timestamptz
);
create index if not exists calendar_feeds_user on public.calendar_feeds(user_id);

alter table public.calendar_feeds enable row level security;
drop policy if exists own_calendar_feeds on public.calendar_feeds;
create policy own_calendar_feeds on public.calendar_feeds for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

-- The hash stays out of the member client. Lookup by hash is service role only.
revoke all on public.calendar_feeds from public, anon, authenticated;
grant select (
  id, user_id, enabled,
  include_personal_transits, include_moons, include_eclipses_stations,
  include_rest_weeks, include_planner_items, include_reminders,
  created_at, updated_at, rotated_at
),
  insert (
    user_id, token_hash, enabled,
    include_personal_transits, include_moons, include_eclipses_stations,
    include_rest_weeks, include_planner_items, include_reminders
  ),
  update (
    token_hash, enabled,
    include_personal_transits, include_moons, include_eclipses_stations,
    include_rest_weeks, include_planner_items, include_reminders,
    updated_at, rotated_at
  ),
  delete on public.calendar_feeds to authenticated;
grant all on public.calendar_feeds to service_role;

notify pgrst, 'reload schema';
commit;
