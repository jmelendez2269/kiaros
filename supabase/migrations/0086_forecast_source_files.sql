-- 0086: keep the forecast a member brought in, and the files that came with it.
-- The words stay private to that member and are always shown with the creator's name.
-- Quoted topic passages can be a little longer than the old gist.
-- 0085 is unrelated and is not required.

begin;

alter table public.followed_forecasts
  add column if not exists source_text text
  check (source_text is null or char_length(source_text) <= 120000);

comment on column public.followed_forecasts.source_text is
  'The transcript or forecast text the member added, kept privately and shown with the creator''s name. Null when none was saved.';

alter table public.forecast_moments
  drop constraint if exists forecast_moments_take_check;

alter table public.forecast_moments
  add constraint forecast_moments_take_check
  check (take is null or char_length(take) <= 1200);

comment on column public.forecast_moments.take is
  'A short passage in the creator''s own words for this topic, shown with their name. Null for moments the member marked.';

create table if not exists public.forecast_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  forecast_id uuid not null references public.followed_forecasts(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 180),
  mime_type text not null check (char_length(mime_type) between 3 and 120),
  byte_size integer not null check (byte_size > 0 and byte_size <= 8000000),
  storage_path text not null unique check (char_length(storage_path) between 10 and 240),
  created_at timestamptz not null default now()
);

create index if not exists forecast_files_forecast
  on public.forecast_files (user_id, forecast_id, created_at);

comment on table public.forecast_files is
  'PDFs and other deliverables a member attached to a forecast they follow. Private to that member.';

alter table public.forecast_files enable row level security;

drop policy if exists own_forecast_files on public.forecast_files;
create policy own_forecast_files on public.forecast_files
  for select
  using (
    user_id = (
      select id from public.user_profiles
      where clerk_user_id = public.app_current_clerk_user_id()
    )
  );

revoke all on public.forecast_files from anon, authenticated;
grant select on public.forecast_files to authenticated;
grant select, insert, update, delete on public.forecast_files to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'forecast-files',
  'forecast-files',
  false,
  8000000,
  array[
    'application/pdf',
    'text/plain',
    'text/markdown',
    'text/vtt',
    'application/x-subrip',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';

commit;
