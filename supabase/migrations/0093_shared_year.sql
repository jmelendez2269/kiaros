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

create or replace function public.shared_year_guard_member_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.shared_year_spaces s where s.id = new.space_id for update;
  if (select count(*) from public.shared_year_members m where m.space_id = new.space_id) >= 2 then
    raise exception 'A shared year holds two people.';
  end if;
  return new;
end $$;

drop trigger if exists shared_year_member_count on public.shared_year_members;
create trigger shared_year_member_count
  before insert on public.shared_year_members
  for each row execute function public.shared_year_guard_member_count();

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
drop policy if exists shared_year_intentions_own_update on public.shared_year_intentions;
drop policy if exists shared_year_intentions_own_delete on public.shared_year_intentions;

drop policy if exists shared_year_notes_member on public.shared_year_journal_notes;
create policy shared_year_notes_member on public.shared_year_journal_notes
  for select to authenticated
  using (
    public.shared_year_is_active_member(space_id)
    and (withdrawn_at is null or user_id = public.shared_year_profile_id())
  );

drop policy if exists shared_year_notes_own_insert on public.shared_year_journal_notes;
drop policy if exists shared_year_notes_own_update on public.shared_year_journal_notes;
create policy shared_year_notes_own_update on public.shared_year_journal_notes
  for update to authenticated
  using (
    user_id = public.shared_year_profile_id()
    and withdrawn_at is null
    and public.shared_year_is_active_member(space_id)
  )
  with check (
    user_id = public.shared_year_profile_id()
    and withdrawn_at is not null
  );

revoke all on public.shared_year_spaces, public.shared_year_members, public.shared_year_invites,
  public.shared_year_intentions, public.shared_year_journal_notes from public, anon, authenticated;

grant select (id, user_id, relationship, plan_year, status, created_at, ended_at)
  on public.shared_year_spaces to authenticated;
grant select (id, user_id, space_id, joined_at, left_at)
  on public.shared_year_members to authenticated;
grant select (id, user_id, space_id, relationship, expires_at, accepted_at, revoked_at, created_at)
  on public.shared_year_invites to authenticated;
grant select (id, user_id, space_id, body, created_at, updated_at)
  on public.shared_year_intentions to authenticated;
grant select (id, user_id, space_id, source_entry_id, entry_date, title, body, withdrawn_at, created_at),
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

create or replace function public.shared_year_create_invite(
  p_relationship text,
  p_plan_year integer,
  p_token_hash text,
  p_expires_at timestamptz
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.shared_year_profile_id();
  space_id uuid;
  open_invites integer;
  active_spaces integer;
begin
  if me is null then
    raise exception 'Sign in to invite someone.';
  end if;
  if p_relationship not in ('partner', 'friend', 'cofounder') then
    raise exception 'Choose partner, friend or cofounder.';
  end if;
  if not exists (select 1 from public.user_profiles p where p.id = me and p.natal_chart is not null) then
    raise exception 'A calculated chart is needed before you can invite someone.';
  end if;

  select count(*) into open_invites
  from public.shared_year_invites i
  where i.user_id = me and i.accepted_at is null and i.revoked_at is null and i.expires_at > now();
  if open_invites >= 3 then
    raise exception 'You can keep 3 open invites at a time. Revoke one to make another.';
  end if;

  select count(*) into active_spaces
  from public.shared_year_members m
  join public.shared_year_spaces s on s.id = m.space_id
  where m.user_id = me and m.left_at is null and s.status = 'active' and s.ended_at is null;
  if active_spaces >= 4 then
    raise exception 'You can keep 4 shared years open at a time.';
  end if;

  insert into public.shared_year_spaces (user_id, relationship, plan_year, status)
  values (me, p_relationship, p_plan_year, 'open')
  returning id into space_id;

  insert into public.shared_year_members (user_id, space_id) values (me, space_id);

  insert into public.shared_year_invites (user_id, space_id, token_hash, relationship, expires_at)
  values (me, space_id, p_token_hash, p_relationship, p_expires_at);

  return space_id;
end $$;

create or replace function public.shared_year_revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.shared_year_profile_id();
  inv public.shared_year_invites%rowtype;
begin
  if me is null then
    raise exception 'Sign in to revoke this invite.';
  end if;
  select * into inv from public.shared_year_invites where id = p_invite for update;
  if not found or inv.user_id <> me then
    raise exception 'That invite is no longer here.';
  end if;
  if inv.accepted_at is not null then
    raise exception 'That invite has already been used.';
  end if;
  update public.shared_year_invites set revoked_at = now() where id = inv.id and revoked_at is null;
  update public.shared_year_spaces
    set status = 'ended', ended_at = now()
    where id = inv.space_id and status = 'open' and ended_at is null;
end $$;

create or replace function public.shared_year_accept_invite(p_token_hash text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.shared_year_profile_id();
  inv public.shared_year_invites%rowtype;
  space public.shared_year_spaces%rowtype;
  active_count integer;
  member_count integer;
  accepted uuid;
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

  select count(*) into member_count from public.shared_year_members m where m.space_id = space.id;
  if member_count >= 2 then
    raise exception 'This invite is no longer open.';
  end if;

  select count(*) into active_count
  from public.shared_year_members m
  join public.shared_year_spaces s on s.id = m.space_id
  where m.user_id = me and m.left_at is null and s.status = 'active' and s.ended_at is null;
  if active_count >= 4 then
    raise exception 'You already have as many shared years as this space allows.';
  end if;

  update public.shared_year_invites
    set accepted_at = now(), accepted_by = me
    where id = inv.id and accepted_at is null and revoked_at is null
    returning id into accepted;
  if accepted is null then
    raise exception 'This invite is no longer open.';
  end if;

  insert into public.shared_year_members (user_id, space_id) values (me, space.id);

  update public.shared_year_spaces
    set status = 'active'
    where id = space.id and status = 'open';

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

  perform 1 from public.shared_year_spaces s where s.id = p_space for update;

  update public.shared_year_members
    set left_at = now()
    where space_id = p_space and left_at is null;

  update public.shared_year_spaces
    set status = 'ended', ended_at = now()
    where id = p_space and ended_at is null;

  delete from public.shared_year_intentions where space_id = p_space;
  delete from public.shared_year_journal_notes where space_id = p_space;
end $$;

create or replace function public.shared_year_add_intention(p_space uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.shared_year_profile_id();
  new_id uuid;
begin
  if me is null or not public.shared_year_is_active_member(p_space) then
    raise exception 'This shared year is no longer open.';
  end if;
  if length(trim(p_body)) < 1 or length(p_body) > 280 then
    raise exception 'Write a short intention for this space.';
  end if;
  insert into public.shared_year_intentions (user_id, space_id, body)
  values (me, p_space, trim(p_body))
  returning id into new_id;
  return new_id;
end $$;

revoke all on function public.shared_year_profile_id(), public.shared_year_is_active_member(uuid),
  public.shared_year_guard_member_count(),
  public.shared_year_preview_invite(text), public.shared_year_create_invite(text, integer, text, timestamptz),
  public.shared_year_revoke_invite(uuid), public.shared_year_accept_invite(text), public.shared_year_leave(uuid),
  public.shared_year_add_intention(uuid, text)
  from public, anon;
grant execute on function public.shared_year_profile_id(), public.shared_year_is_active_member(uuid),
  public.shared_year_preview_invite(text), public.shared_year_create_invite(text, integer, text, timestamptz),
  public.shared_year_revoke_invite(uuid), public.shared_year_accept_invite(text), public.shared_year_leave(uuid),
  public.shared_year_add_intention(uuid, text)
  to authenticated;
grant execute on function public.shared_year_preview_invite(text) to anon;

notify pgrst, 'reload schema';
commit;
