-- 0089: Find a good time. Saved windows, outcomes, and the personal-tuning switch.
-- Private to the member. Turn on with KIAROS_DATE_FINDER=true.
begin;

create table if not exists public.date_finder_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.user_profiles(id) on delete cascade,
  personal_tuning boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.date_finder_choices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  intention_id text not null check (intention_id in (
    'release', 'cleanse', 'begin', 'ask', 'money', 'love',
    'courage', 'study', 'rest', 'creative', 'home', 'health'
  )),
  title text check (title is null or length(title) between 1 and 120),
  item_date date not null,
  start_minute integer not null check (start_minute >= 0 and start_minute < 1440),
  duration_minutes integer not null check (duration_minutes > 0 and duration_minutes <= 240),
  window_start timestamptz not null,
  window_end timestamptz not null,
  hour_ruler text not null check (hour_ruler in ('Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn')),
  slot text not null check (slot in ('strongest', 'soonest', 'also', 'workable', 'tonight')),
  tier text not null check (tier in ('Strong', 'Good', 'Workable', 'Gentle')),
  reasons jsonb not null default '{"for":[],"against":[]}'::jsonb,
  plan_item_id uuid references public.plan_items(id) on delete set null,
  outcome text check (outcome is null or outcome in ('well', 'mixed', 'hard', 'skipped')),
  outcome_note text check (outcome_note is null or length(outcome_note) <= 400),
  outcome_at timestamptz,
  created_at timestamptz not null default now(),
  check (window_end > window_start)
);

create index if not exists date_finder_choices_user_date
  on public.date_finder_choices (user_id, item_date desc, start_minute);

alter table public.date_finder_settings enable row level security;
alter table public.date_finder_choices enable row level security;

drop policy if exists own_date_finder_settings on public.date_finder_settings;
create policy own_date_finder_settings on public.date_finder_settings for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

drop policy if exists own_date_finder_choices on public.date_finder_choices;
create policy own_date_finder_choices on public.date_finder_choices for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

revoke all on public.date_finder_settings from public, anon, authenticated;
revoke all on public.date_finder_choices from public, anon, authenticated;
grant select, insert, update, delete on public.date_finder_settings to authenticated, service_role;
grant select, insert, update, delete on public.date_finder_choices to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
