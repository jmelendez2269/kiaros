-- 0088: send-only AI connector. A member switches it on, then an assistant
-- may write a pending inbox item. Tokens are stored hashed. No read tools.
-- Turn on with KIAROS_AI_CONNECTOR=true. Idempotent.
begin;

create table if not exists public.ai_connector_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.user_profiles(id) on delete cascade,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_connector_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  token_hash text not null unique check (length(token_hash) = 64),
  token_prefix text not null check (length(token_prefix) between 8 and 16),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists ai_connector_tokens_user on public.ai_connector_tokens(user_id, created_at desc);

create table if not exists public.ai_connector_rate (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  window_start timestamptz not null,
  call_count integer not null default 0 check (call_count >= 0),
  unique (user_id, window_start)
);

alter table public.ai_connector_settings enable row level security;
alter table public.ai_connector_tokens enable row level security;
alter table public.ai_connector_rate enable row level security;

drop policy if exists own_ai_connector_settings on public.ai_connector_settings;
create policy own_ai_connector_settings on public.ai_connector_settings for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

drop policy if exists own_ai_connector_tokens on public.ai_connector_tokens;
create policy own_ai_connector_tokens on public.ai_connector_tokens for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

drop policy if exists own_ai_connector_rate on public.ai_connector_rate;
create policy own_ai_connector_rate on public.ai_connector_rate for select to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

revoke all on public.ai_connector_settings from public, anon, authenticated;
revoke all on public.ai_connector_tokens from public, anon, authenticated;
revoke all on public.ai_connector_rate from public, anon, authenticated;

grant select, insert, update on public.ai_connector_settings to authenticated;
grant select (id, user_id, token_prefix, created_at, last_used_at, revoked_at),
  insert (user_id, token_hash, token_prefix),
  update (revoked_at, last_used_at)
  on public.ai_connector_tokens to authenticated;
grant select on public.ai_connector_rate to authenticated;

grant all on public.ai_connector_settings to service_role;
grant all on public.ai_connector_tokens to service_role;
grant all on public.ai_connector_rate to service_role;

notify pgrst, 'reload schema';
commit;
