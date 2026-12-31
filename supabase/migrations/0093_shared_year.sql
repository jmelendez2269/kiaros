-- 0093: a shared year between two members. Derived sky is calculated in the
-- app. This schema stores membership, hashed invite tokens, optional
-- intentions, and journal snapshots a writer chose to share.
-- Turn on with KIAROS_SHARED_YEAR=true. Idempotent.

begin;

create table if not exists public.shared_year_spaces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  relationship text not null check (relationship in ('partner', 'friend', 'cofounder')),
  plan_year integer not null check (plan_year between 2020 and 2100),
  status text not null default 'open' check (status in ('open', 'active', 'ended')),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists shared_year_spaces_owner on public.shared_year_spaces(user_id, status);

create table if not exists public.shared_year_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  space_id uuid not null references public.shared_year_spaces(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (space_id, user_id)
);
create index if not exists shared_year_members_user on public.shared_year_members(user_id, space_id);
create unique index if not exists shared_year_members_one_seat
  on public.shared_year_members(space_id, user_id);

create table if not exists public.shared_year_invites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  space_id uuid not null references public.shared_year_spaces(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  relationship text not null check (relationship in ('partner', 'friend', 'cofounder')),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references public.user_profiles(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists shared_year_invites_owner on public.shared_year_invites(user_id, expires_at);

create table if not exists public.shared_year_intentions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  space_id uuid not null references public.shared_year_spaces(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists shared_year_intentions_space on public.shared_year_intentions(space_id, created_at);

create table if not exists public.shared_year_journal_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  space_id uuid not null references public.shared_year_spaces(id) on delete cascade,
  source_entry_id uuid,
  entry_date date not null,
  title text check (title is null or length(title) between 1 and 80),
  body text not null check (length(trim(body)) between 1 and 4000),
  withdrawn_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists shared_year_journal_notes_space on public.shared_year_journal_notes(space_id, created_at);

create or replace function public.shared_year_profile_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.user_profiles p
  where p.clerk_user_id = public.app_current_clerk_user_id()
  limit 1
$$;

create or replace function public.shared_year_is_active_member(p_space uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.shared_year_members m
    join public.shared_year_spaces s on s.id = m.space_id
    where m.space_id = p_space
      and m.user_id = public.shared_year_profile_id()
      and m.left_at is null
      and s.status = 'active'
      and s.ended_at is null
  )
$$;

alter table public.shared_year_spaces enable row level security;
alter table public.shared_year_members enable row level security;
alter table public.shared_year_invites enable row level security;
alter table public.shared_year_intentions enable row level security;
alter table public.shared_year_journal_notes enable row level security;

drop policy if exists shared_year_spaces_member on public.shared_year_spaces;
create policy shared_year_spaces_member on public.shared_year_spaces
  for select to authenticated
  using (
    user_id = public.shared_year_profile_id()
    or public.shared_year_is_active_member(id)
  );

drop policy if exists shared_year_members_visible on public.shared_year_members;
create policy shared_year_members_visible on public.shared_year_members
  for select to authenticated
  using (
    user_id = public.shared_year_profile_id()
    or public.shared_year_is_active_member(space_id)
  );

drop policy if exists shared_year_invites_owner on public.shared_year_invites;
create policy shared_year_invites_owner on public.shared_year_invites
  for select to authenticated
  using (user_id = public.shared_year_profile_id());

drop policy if exists shared_year_intentions_member on public.shared_year_intentions;
create policy shared_year_intentions_member on public.shared_year_intentions
  for select to authenticated
  using (public.shared_year_is_active_member(space_id));

drop policy if exists shared_year_intentions_own_write on public.shared_year_intentions;
create policy shared_year_intentions_own_write on public.shared_year_intentions
  for insert to authenticated
  with check (
    user_id = public.shared_year_profile_id()
    and public.shared_year_is_active_member(space_id)
  );

drop policy if exists shared_year_intentions_own_update on public.shared_year_intentions;
create policy shared_year_intentions_own_update on public.shared_year_intentions
  for update to authenticated
  using (user_id = public.shared_year_profile_id() and public.shared_year_is_active_member(space_id))
  with check (user_id = public.shared_year_profile_id() and public.shared_year_is_active_member(space_id));

drop policy if exists shared_year_intentions_own_delete on public.shared_year_intentions;
create policy shared_year_intentions_own_delete on public.shared_year_intentions
  for delete to authenticated
  using (user_id = public.shared_year_profile_id());

drop policy if exists shared_year_notes_member on public.shared_year_journal_notes;
create policy shared_year_notes_member on public.shared_year_journal_notes
  for select to authenticated
  using (
    withdrawn_at is null
    and public.shared_year_is_active_member(space_id)
  );

drop policy if exists shared_year_notes_own_insert on public.shared_year_journal_notes;
create policy shared_year_notes_own_insert on public.shared_year_journal_notes
  for insert to authenticated
  with check (
    user_id = public.shared_year_profile_id()
    and public.shared_year_is_active_member(space_id)
  );

drop policy if exists shared_year_notes_own_update on public.shared_year_journal_notes;
create policy shared_year_notes_own_update on public.shared_year_journal_notes
  for update to authenticated
  using (user_id = public.shared_year_profile_id())
  with check (user_id = public.shared_year_profile_id());

revoke all on public.shared_year_spaces, public.shared_year_members, public.shared_year_invites,
  public.shared_year_intentions, public.shared_year_journal_notes from public, anon, authenticated;

grant select (id, user_id, relationship, plan_year, status, created_at, ended_at)
  on public.shared_year_spaces to authenticated;
grant select (id, user_id, space_id, joined_at, left_at)
  on public.shared_year_members to authenticated;
grant select (id, user_id, space_id, relationship, expires_at, accepted_at, revoked_at, created_at)
  on public.shared_year_invites to authenticated;
grant select, insert, update, delete on public.shared_year_intentions to authenticated;
grant select (id, user_id, space_id, source_entry_id, entry_date, title, body, withdrawn_at, created_at),
  insert (user_id, space_id, source_entry_id, entry_date, title, body),
  update (withdrawn_at)
  on public.shared_year_journal_notes to authenticated;

grant all on public.shared_year_spaces, public.shared_year_members, public.shared_year_invites,
  public.shared_year_intentions, public.shared_year_journal_notes to service_role;

create or replace function public.shared_year_preview_invite(p_token_hash text)
returns table (
  relationship text,
  expires_at timestamptz,
  inviter_name text,
  open boolean
)
language sql stable security definer set search_path = '' as $$
  select
    i.relationship,
    i.expires_at,
    coalesce(nullif(trim(p.display_name), ''), 'A member'),
    (i.accepted_at is null and i.revoked_at is null and i.expires_at > now() and s.status = 'open' and s.ended_at is null)
  from public.shared_year_invites i
  join public.shared_year_spaces s on s.id = i.space_id
  join public.user_profiles p on p.id = i.user_id
  where i.token_hash = p_token_hash
  limit 1
$$;

create or replace function public.shared_year_accept_invite(p_token_hash text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.shared_year_profile_id();
  inv public.shared_year_invites%rowtype;
  space public.shared_year_spaces%rowtype;
  active_count integer;
begin
  if me is null then
    raise exception 'Sign in to join this shared year.';
  end if;

  select * into inv from public.shared_year_invites where token_hash = p_token_hash for update;
  if not found then
    raise exception 'This invite is no longer open.';
  end if;
  if inv.accepted_at is not null or inv.revoked_at is not null or inv.expires_at <= now() then
    raise exception 'This invite is no longer open.';
  end if;
  if inv.user_id = me then
    raise exception 'This invite is for someone else.';
  end if;
  if not exists (select 1 from public.user_profiles p where p.id = me and p.natal_chart is not null) then
    raise exception 'A calculated chart is needed to join this shared year.';
  end if;

  select * into space from public.shared_year_spaces where id = inv.space_id for update;
  if space.status <> 'open' or space.ended_at is not null then
    raise exception 'This invite is no longer open.';
  end if;

  select count(*) into active_count
  from public.shared_year_members m
  join public.shared_year_spaces s on s.id = m.space_id
  where m.user_id = me and m.left_at is null and s.status = 'active' and s.ended_at is null;
  if active_count >= 4 then
    raise exception 'You already have as many shared years as this space allows.';
  end if;

  insert into public.shared_year_members (user_id, space_id)
  values (me, space.id)
  on conflict (space_id, user_id) do update set left_at = null, joined_at = now();

  update public.shared_year_invites
    set accepted_at = now(), accepted_by = me
    where id = inv.id and accepted_at is null;

  update public.shared_year_spaces
    set status = 'active'
    where id = space.id;

  return space.id;
end $$;

create or replace function public.shared_year_leave(p_space uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.shared_year_profile_id();
begin
  if me is null then
    raise exception 'Sign in to leave this shared year.';
  end if;
  if not public.shared_year_is_active_member(p_space) then
    raise exception 'This shared year is no longer open.';
  end if;

  update public.shared_year_members
    set left_at = now()
    where space_id = p_space and user_id = me and left_at is null;

  update public.shared_year_spaces
    set status = 'ended', ended_at = now()
    where id = p_space and ended_at is null;
end $$;

revoke all on function public.shared_year_profile_id(), public.shared_year_is_active_member(uuid),
  public.shared_year_preview_invite(text), public.shared_year_accept_invite(text), public.shared_year_leave(uuid)
  from public, anon;
grant execute on function public.shared_year_profile_id(), public.shared_year_is_active_member(uuid),
  public.shared_year_preview_invite(text), public.shared_year_accept_invite(text), public.shared_year_leave(uuid)
  to authenticated;
grant execute on function public.shared_year_preview_invite(text) to anon;

notify pgrst, 'reload schema';
commit;
