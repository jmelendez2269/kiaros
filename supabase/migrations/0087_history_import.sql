-- 0087: history import inbox. A member brings dated turning points, old
-- journals, calendar events, chosen conversations and notebook pages. Each
-- piece waits here until they keep it as a life event or a journal entry.
-- Turn on with KIAROS_HISTORY_IMPORT=true. Idempotent.
begin;

create table if not exists public.history_inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  title text check (title is null or length(title) between 1 and 180),
  body text not null check (length(body) <= 12000),
  original_date date,
  source text not null check (source in (
    'turning_point', 'journal_file', 'calendar', 'chatgpt', 'claude',
    'photo', 'kairos_export', 'connector'
  )),
  author_kind text not null check (author_kind in ('self', 'ai', 'other')),
  status text not null default 'pending' check (status in ('pending', 'keeping', 'imported', 'discarded')),
  dedupe_key text not null check (length(dedupe_key) between 8 and 80),
  destination text check (destination is null or destination in ('journal', 'moment')),
  destination_id uuid,
  include_in_insights boolean not null default false,
  include_in_stelloquy boolean not null default false,
  transcript text check (transcript is null or length(transcript) <= 60000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, dedupe_key),
  check (status = 'discarded' or length(trim(body)) >= 1)
);

create index if not exists history_inbox_items_user_status
  on public.history_inbox_items (user_id, status, original_date);

alter table public.history_inbox_items enable row level security;
drop policy if exists own_history_inbox_items on public.history_inbox_items;
create policy own_history_inbox_items on public.history_inbox_items for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

revoke all on public.history_inbox_items from public, anon, authenticated;
grant select on public.history_inbox_items to authenticated;
grant insert (
  user_id, title, body, original_date, source, author_kind, dedupe_key,
  include_in_insights, include_in_stelloquy, transcript
) on public.history_inbox_items to authenticated;
grant update (
  title, body, original_date, status, dedupe_key, destination, destination_id,
  include_in_insights, include_in_stelloquy, transcript, updated_at
) on public.history_inbox_items to authenticated;
grant all on public.history_inbox_items to service_role;

-- Photo transcription attempts. Members can read their count. Only the
-- claim function can raise it, so discarding inbox rows cannot reset the cap.
create table if not exists public.history_photo_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  period_month date not null,
  attempts integer not null default 0 check (attempts >= 0),
  unique (user_id, period_month)
);

alter table public.history_photo_attempts enable row level security;
drop policy if exists own_history_photo_attempts on public.history_photo_attempts;
create policy own_history_photo_attempts on public.history_photo_attempts for select to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

revoke all on public.history_photo_attempts from public, anon, authenticated;
grant select on public.history_photo_attempts to authenticated;
grant all on public.history_photo_attempts to service_role;

create or replace function public.claim_history_photo_attempt(p_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile uuid;
  month date := date_trunc('month', timezone('utc', now()))::date;
  used integer;
begin
  if p_limit is null or p_limit < 1 then
    return -1;
  end if;
  select p.id into profile
    from public.user_profiles p
    where p.clerk_user_id = public.app_current_clerk_user_id();
  if profile is null then
    return -1;
  end if;
  insert into public.history_photo_attempts (user_id, period_month, attempts)
    values (profile, month, 0)
    on conflict (user_id, period_month) do nothing;
  update public.history_photo_attempts
    set attempts = attempts + 1
    where user_id = profile and period_month = month and attempts < p_limit
    returning attempts into used;
  if used is null then
    return -1;
  end if;
  return used;
end
$$;

revoke all on function public.claim_history_photo_attempt(integer) from public, anon;
grant execute on function public.claim_history_photo_attempt(integer) to authenticated;

notify pgrst, 'reload schema';
commit;
