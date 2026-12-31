-- 0087: history import inbox. A member brings dated turning points, old
-- journals, calendar events, chosen conversations and notebook pages. Each
-- piece waits here until they keep it as a life event or a journal entry.
-- Turn on with KIAROS_HISTORY_IMPORT=true. Idempotent.
begin;

create table if not exists public.history_inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  title text check (title is null or length(title) between 1 and 180),
  body text not null check (length(trim(body)) >= 1 and length(body) <= 12000),
  original_date date not null,
  source text not null check (source in (
    'turning_point', 'journal_file', 'calendar', 'chatgpt', 'claude',
    'photo', 'kairos_export', 'connector'
  )),
  author_kind text not null check (author_kind in ('self', 'ai', 'other')),
  status text not null default 'pending' check (status in ('pending', 'imported', 'discarded')),
  dedupe_key text not null check (length(dedupe_key) between 8 and 80),
  destination text check (destination is null or destination in ('journal', 'moment')),
  destination_id uuid,
  include_in_insights boolean not null default false,
  include_in_stelloquy boolean not null default false,
  transcript text check (transcript is null or length(transcript) <= 60000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create index if not exists history_inbox_items_user_status
  on public.history_inbox_items (user_id, status, original_date);

alter table public.history_inbox_items enable row level security;
drop policy if exists own_history_inbox_items on public.history_inbox_items;
create policy own_history_inbox_items on public.history_inbox_items for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

revoke all on public.history_inbox_items from public, anon, authenticated;
grant select, insert, update, delete on public.history_inbox_items to authenticated;
grant all on public.history_inbox_items to service_role;

notify pgrst, 'reload schema';
commit;
