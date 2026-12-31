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
drop policy if exists history_inbox_items_select on public.history_inbox_items;
drop policy if exists history_inbox_items_insert on public.history_inbox_items;
drop policy if exists history_inbox_items_update on public.history_inbox_items;
create policy history_inbox_items_select on public.history_inbox_items for select to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));
create policy history_inbox_items_insert on public.history_inbox_items for insert to authenticated
  with check (
    status = 'pending'
    and user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id())
  );
create policy history_inbox_items_update on public.history_inbox_items for update to authenticated
  using (
    status = 'pending'
    and user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id())
  )
  with check (
    status = 'pending'
    and user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id())
  );

revoke all on public.history_inbox_items from public, anon, authenticated;
grant select on public.history_inbox_items to authenticated;
grant insert (
  user_id, title, body, original_date, source, author_kind, dedupe_key,
  include_in_insights, include_in_stelloquy, transcript
) on public.history_inbox_items to authenticated;
grant update (title, body, original_date) on public.history_inbox_items to authenticated;
grant all on public.history_inbox_items to service_role;

create or replace function public.history_inbox_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end
$$;

drop trigger if exists history_inbox_items_touch on public.history_inbox_items;
create trigger history_inbox_items_touch
  before update on public.history_inbox_items
  for each row execute function public.history_inbox_touch_updated_at();

create or replace function public.history_inbox_owner()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
    from public.user_profiles p
    where p.clerk_user_id = public.app_current_clerk_user_id()
$$;

create or replace function public.claim_history_inbox_item(p_id uuid)
returns public.history_inbox_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile uuid := public.history_inbox_owner();
  claimed public.history_inbox_items;
begin
  if profile is null or p_id is null then
    return null;
  end if;
  update public.history_inbox_items
    set status = 'keeping'
    where id = p_id and user_id = profile and status = 'pending'
    returning * into claimed;
  return claimed;
end
$$;

create or replace function public.release_history_inbox_item(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile uuid := public.history_inbox_owner();
  released uuid;
begin
  if profile is null or p_id is null then
    return false;
  end if;
  update public.history_inbox_items
    set status = 'pending'
    where id = p_id and user_id = profile and status = 'keeping'
    returning id into released;
  return released is not null;
end
$$;

create or replace function public.mark_history_inbox_imported(
  p_id uuid,
  p_date date,
  p_title text,
  p_body text,
  p_destination text,
  p_destination_id uuid,
  p_include_in_insights boolean,
  p_include_in_stelloquy boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile uuid := public.history_inbox_owner();
  marked uuid;
begin
  if profile is null or p_id is null or p_date is null or p_destination_id is null then
    return false;
  end if;
  if p_destination is null or p_destination not in ('journal', 'moment') then
    return false;
  end if;
  if p_body is null or length(trim(p_body)) < 1 or length(p_body) > 12000 then
    return false;
  end if;
  update public.history_inbox_items
    set status = 'imported',
        original_date = p_date,
        title = p_title,
        body = p_body,
        destination = p_destination,
        destination_id = p_destination_id,
        include_in_insights = coalesce(p_include_in_insights, false),
        include_in_stelloquy = coalesce(p_include_in_stelloquy, false)
    where id = p_id and user_id = profile and status = 'keeping'
    returning id into marked;
  return marked is not null;
end
$$;

create or replace function public.discard_history_inbox_item(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile uuid := public.history_inbox_owner();
  discarded uuid;
begin
  if profile is null or p_id is null then
    return false;
  end if;
  update public.history_inbox_items
    set status = 'discarded',
        title = null,
        body = '',
        transcript = null,
        dedupe_key = 'discarded-' || id::text
    where id = p_id and user_id = profile and status = 'pending'
    returning id into discarded;
  return discarded is not null;
end
$$;

revoke all on function public.history_inbox_owner() from public, anon, authenticated;
revoke all on function public.claim_history_inbox_item(uuid) from public, anon;
revoke all on function public.release_history_inbox_item(uuid) from public, anon;
revoke all on function public.mark_history_inbox_imported(uuid, date, text, text, text, uuid, boolean, boolean) from public, anon;
revoke all on function public.discard_history_inbox_item(uuid) from public, anon;
grant execute on function public.claim_history_inbox_item(uuid) to authenticated;
grant execute on function public.release_history_inbox_item(uuid) to authenticated;
grant execute on function public.mark_history_inbox_imported(uuid, date, text, text, text, uuid, boolean, boolean) to authenticated;
grant execute on function public.discard_history_inbox_item(uuid) to authenticated;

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
