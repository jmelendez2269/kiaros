-- 0091: Stelloquy action proposals. Tools only write pending rows.
-- The planner and Blueprint change after the member approves.
-- Turn on with KIAROS_STELLOQUY_ACTIONS=true.
begin;

create table if not exists public.stelloquy_action_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  kind text not null check (kind in ('planner', 'year_rework')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists stelloquy_action_proposals_user
  on public.stelloquy_action_proposals(user_id, created_at desc);

alter table public.stelloquy_action_proposals enable row level security;
drop policy if exists own_stelloquy_action_proposals on public.stelloquy_action_proposals;
create policy own_stelloquy_action_proposals on public.stelloquy_action_proposals for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

revoke all on public.stelloquy_action_proposals from public, anon, authenticated;
grant select, insert, update on public.stelloquy_action_proposals to authenticated;
grant all on public.stelloquy_action_proposals to service_role;

notify pgrst, 'reload schema';
commit;
