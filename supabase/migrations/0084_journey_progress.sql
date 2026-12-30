-- 0084: drafts of the year crossing and onboarding, and dismissed notices,
-- kept on the member's account. Additive: until this is applied the app
-- remembers the same things in the browser.
begin;

create table if not exists public.journey_progress (
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  -- 'crossing:2027', 'onboarding' or 'notices'
  journey text not null check (journey ~ '^(crossing:[0-9]{4}|onboarding|notices)$'),
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32768),
  updated_at timestamptz not null default now(),
  primary key (user_id, journey)
);

alter table public.journey_progress enable row level security;
drop policy if exists own_journey_progress on public.journey_progress;
create policy own_journey_progress on public.journey_progress for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));
revoke all on public.journey_progress from public, anon, authenticated;
grant select, insert, update, delete on public.journey_progress to authenticated, service_role;

commit;
