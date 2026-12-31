-- 0092: Kairos for astrologers. Practice applications, follow-along spaces,
-- companion guides, referral attributions and opt-out requests.
-- No AI reads these tables. Turn on with KIAROS_PRACTICE=true.
-- Never apply this from an agent session; it is for the owner to run.
-- Membership, space status, approval, publish and takedown change only
-- through the functions below. A table-level UPDATE grant would override
-- any column revoke, so authenticated gets no UPDATE on those tables.
begin;

create table if not exists public.practice_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.user_profiles(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  approved_name text check (approved_name is null or length(trim(approved_name)) between 1 and 80),
  pending_name text check (pending_name is null or length(trim(pending_name)) between 1 and 80),
  bio text not null default '' check (length(bio) <= 400),
  website_url text check (website_url is null or (website_url ~* '^https?://' and length(website_url) <= 500)),
  referral_code text not null unique check (referral_code ~ '^[a-z0-9]{8,16}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.practice_profiles add column if not exists approved_name text;
alter table public.practice_profiles add column if not exists pending_name text;
alter table public.practice_profiles add column if not exists status text not null default 'pending';

create table if not exists public.practice_spaces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  client_user_id uuid references public.user_profiles(id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 120),
  themes text[] not null default '{}' check (cardinality(themes) <= 8),
  status text not null default 'open' check (status in ('open', 'ended')),
  ended_at timestamptz,
  ended_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, id),
  check (client_user_id is null or client_user_id <> user_id)
);
create index if not exists practice_spaces_owner on public.practice_spaces(user_id, created_at desc);
create index if not exists practice_spaces_client on public.practice_spaces(client_user_id);

create table if not exists public.practice_moments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  space_id uuid not null,
  occurs_on date not null,
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 2000),
  created_at timestamptz not null default now(),
  foreign key (user_id, space_id) references public.practice_spaces(user_id, id) on delete cascade,
  unique (space_id, id)
);
create index if not exists practice_moments_space on public.practice_moments(space_id, occurs_on);

create table if not exists public.practice_invites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  space_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (user_id, space_id) references public.practice_spaces(user_id, id) on delete cascade
);
create index if not exists practice_invites_space on public.practice_invites(space_id, created_at desc);

create table if not exists public.practice_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  space_id uuid not null references public.practice_spaces(id) on delete cascade,
  moment_id uuid not null,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, moment_id),
  foreign key (space_id, moment_id) references public.practice_moments(space_id, id) on delete cascade
);
create index if not exists practice_notes_space on public.practice_notes(space_id, user_id);

create table if not exists public.practice_recaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  space_id uuid not null references public.practice_spaces(id) on delete cascade,
  covering_note text not null default '' check (length(covering_note) <= 2000),
  sent_at timestamptz not null default now()
);
create index if not exists practice_recaps_space on public.practice_recaps(space_id, sent_at desc);

create table if not exists public.practice_recap_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  recap_id uuid not null references public.practice_recaps(id) on delete cascade,
  moment_id uuid references public.practice_moments(id) on delete set null,
  occurs_on date not null,
  moment_title text not null check (length(moment_title) between 1 and 120),
  note_body text not null check (length(note_body) between 1 and 4000)
);
create index if not exists practice_recap_items_recap on public.practice_recap_items(recap_id);

create table if not exists public.practice_guides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  credit text not null check (length(trim(credit)) between 1 and 120),
  original_url text not null check (original_url ~* '^https?://' and length(original_url) <= 500),
  plan_year integer not null check (plan_year between 2000 and 2100),
  share_code text not null unique check (share_code ~ '^[a-z0-9]{8,16}$'),
  published_at timestamptz,
  taken_down_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);
alter table public.practice_guides add column if not exists taken_down_at timestamptz;
create index if not exists practice_guides_owner on public.practice_guides(user_id, created_at desc);

create table if not exists public.practice_guide_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  guide_id uuid not null,
  occurs_on date not null,
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 4000),
  created_at timestamptz not null default now(),
  foreign key (user_id, guide_id) references public.practice_guides(user_id, id) on delete cascade
);
create index if not exists practice_guide_entries_guide on public.practice_guide_entries(guide_id, occurs_on);

create table if not exists public.practice_guide_follows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  guide_id uuid not null references public.practice_guides(id) on delete cascade,
  created_at timestamptz not null default now(),
  unfollowed_at timestamptz,
  unique (user_id, guide_id)
);

create table if not exists public.practice_guide_reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  guide_id uuid not null references public.practice_guides(id) on delete cascade,
  entry_id uuid not null references public.practice_guide_entries(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_id)
);

-- First-touch attribution of a new account. Ready for a later revenue share; no payout lives here.
create table if not exists public.practice_referrals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.user_profiles(id) on delete cascade,
  practitioner_user_id uuid not null references public.user_profiles(id) on delete cascade,
  source text not null check (source in ('invite', 'guide', 'code')),
  source_id uuid,
  created_at timestamptz not null default now(),
  check (user_id <> practitioner_user_id)
);
create index if not exists practice_referrals_practitioner on public.practice_referrals(practitioner_user_id, created_at desc);

create table if not exists public.practice_opt_outs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.user_profiles(id) on delete set null,
  astrologer_name text not null check (length(trim(astrologer_name)) between 1 and 120),
  work_url text check (work_url is null or (work_url ~* '^https?://' and length(work_url) <= 500)),
  note text not null default '' check (length(note) <= 2000),
  status text not null default 'pending' check (status in ('pending', 'reviewed')),
  created_at timestamptz not null default now()
);
create index if not exists practice_opt_outs_status on public.practice_opt_outs(status, created_at desc);

create or replace function public.practice_current_profile_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.user_profiles p
  where p.clerk_user_id = public.app_current_clerk_user_id()
$$;

create or replace function public.practice_guide_open(p_guide uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.practice_guides g
    join public.practice_profiles pr on pr.user_id = g.user_id
    where g.id = p_guide
      and g.published_at is not null
      and g.taken_down_at is null
      and pr.status = 'approved'
  )
$$;

create or replace function public.practice_is_approved(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.practice_profiles pr
    where pr.user_id = p_user and pr.status = 'approved' and pr.approved_name is not null
  )
$$;

create or replace function public.practice_guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.approved_name := null;
    new.pending_name := null;
    new.updated_at := now();
    return new;
  end if;
  if current_setting('role', true) = 'authenticated'
     and current_setting('practice.internal', true) is distinct from '1' then
    raise exception 'profile locked';
  end if;
  return new;
end $$;

create or replace function public.practice_guard_space() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not public.practice_is_approved(new.user_id) then
      raise exception 'practice not approved';
    end if;
    new.client_user_id := null;
    new.status := 'open';
    new.ended_at := null;
    new.ended_by := null;
    return new;
  end if;
  if current_setting('role', true) = 'authenticated'
     and current_setting('practice.internal', true) is distinct from '1' then
    raise exception 'space locked';
  end if;
  return new;
end $$;

create or replace function public.practice_guard_moment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare st text;
begin
  select status into st from public.practice_spaces where id = coalesce(new.space_id, old.space_id);
  if st is distinct from 'open' then
    raise exception 'space closed';
  end if;
  return coalesce(new, old);
end $$;

create or replace function public.practice_guard_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sp public.practice_spaces%rowtype;
begin
  if not public.practice_is_approved(new.user_id) then
    raise exception 'practice not approved';
  end if;
  select * into sp from public.practice_spaces where id = new.space_id;
  if not found or sp.user_id <> new.user_id or sp.status <> 'open' or sp.client_user_id is not null then
    raise exception 'invite blocked';
  end if;
  new.used_at := null;
  new.used_by := null;
  return new;
end $$;

create or replace function public.practice_guard_note() returns trigger
language plpgsql security definer set search_path = '' as $$
declare st text;
begin
  select status into st from public.practice_spaces
    where id = new.space_id and client_user_id = new.user_id;
  if st is distinct from 'open' then
    raise exception 'space closed';
  end if;
  if not exists (
    select 1 from public.practice_moments m
    where m.id = new.moment_id and m.space_id = new.space_id
  ) then
    raise exception 'moment mismatch';
  end if;
  return new;
end $$;

create or replace function public.practice_guard_guide() returns trigger
language plpgsql security definer set search_path = '' as $$
declare approved text;
begin
  select approved_name into approved from public.practice_profiles
    where user_id = new.user_id and status = 'approved';
  if tg_op = 'INSERT' then
    if approved is null then
      raise exception 'practice not approved';
    end if;
    new.credit := approved;
    new.published_at := null;
    new.taken_down_at := null;
    return new;
  end if;
  if current_setting('role', true) = 'authenticated'
     and current_setting('practice.internal', true) is distinct from '1' then
    if old.taken_down_at is not null then
      raise exception 'guide taken down';
    end if;
    new.credit := coalesce(approved, old.credit);
    new.published_at := old.published_at;
    new.taken_down_at := old.taken_down_at;
    new.share_code := old.share_code;
    new.user_id := old.user_id;
  end if;
  return new;
end $$;

create or replace function public.practice_guard_guide_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
declare taken timestamptz;
begin
  select taken_down_at into taken from public.practice_guides where id = coalesce(new.guide_id, old.guide_id);
  if taken is not null then
    raise exception 'guide taken down';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists practice_guard_profile on public.practice_profiles;
create trigger practice_guard_profile before insert or update on public.practice_profiles
  for each row execute function public.practice_guard_profile();
drop trigger if exists practice_guard_space on public.practice_spaces;
create trigger practice_guard_space before insert or update on public.practice_spaces
  for each row execute function public.practice_guard_space();
drop trigger if exists practice_guard_moment on public.practice_moments;
create trigger practice_guard_moment before insert or update or delete on public.practice_moments
  for each row execute function public.practice_guard_moment();
drop trigger if exists practice_guard_invite on public.practice_invites;
create trigger practice_guard_invite before insert on public.practice_invites
  for each row execute function public.practice_guard_invite();
drop trigger if exists practice_guard_note on public.practice_notes;
create trigger practice_guard_note before insert or update on public.practice_notes
  for each row execute function public.practice_guard_note();
drop trigger if exists practice_guard_guide on public.practice_guides;
create trigger practice_guard_guide before insert or update on public.practice_guides
  for each row execute function public.practice_guard_guide();
drop trigger if exists practice_guard_guide_entry on public.practice_guide_entries;
create trigger practice_guard_guide_entry before insert or update or delete on public.practice_guide_entries
  for each row execute function public.practice_guard_guide_entry();

create or replace function public.practice_record_referral(
  p_practitioner uuid, p_source text, p_source_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.practice_current_profile_id();
  born timestamptz;
begin
  if me is null or p_practitioner is null or me = p_practitioner then
    return;
  end if;
  if p_source not in ('invite', 'guide', 'code') then
    return;
  end if;
  select created_at into born from public.user_profiles where id = me;
  if born is null or born < now() - interval '7 days' then
    return;
  end if;
  if exists (
    select 1 from public.product_entitlements e
    where e.user_id = me and e.status <> 'revoked'
  ) then
    return;
  end if;
  insert into public.practice_referrals (user_id, practitioner_user_id, source, source_id)
  values (me, p_practitioner, p_source, p_source_id)
  on conflict (user_id) do nothing;
end $$;

create or replace function public.practice_invite_preview(p_hash text)
returns table (
  space_id uuid,
  title text,
  practitioner_name text,
  expires_at timestamptz,
  used boolean,
  ended boolean
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, pr.approved_name, i.expires_at,
    (i.used_at is not null), (s.status = 'ended')
  from public.practice_invites i
  join public.practice_spaces s on s.id = i.space_id
  join public.practice_profiles pr on pr.user_id = s.user_id
  where i.token_hash = p_hash and pr.status = 'approved'
$$;

create or replace function public.practice_accept_invite(p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.practice_current_profile_id();
  inv public.practice_invites%rowtype;
  sp public.practice_spaces%rowtype;
begin
  if me is null then
    raise exception 'profile missing';
  end if;
  select * into inv from public.practice_invites where token_hash = p_hash for update;
  if not found then
    raise exception 'invite missing';
  end if;
  if inv.used_at is not null then
    raise exception 'invite used';
  end if;
  if inv.expires_at <= now() then
    raise exception 'invite expired';
  end if;
  select * into sp from public.practice_spaces where id = inv.space_id for update;
  if not found or sp.status <> 'open' then
    raise exception 'space closed';
  end if;
  if not public.practice_is_approved(sp.user_id) then
    raise exception 'practice not approved';
  end if;
  if sp.user_id = me then
    raise exception 'own invite';
  end if;
  if sp.client_user_id is not null then
    raise exception 'space taken';
  end if;
  perform set_config('practice.internal', '1', true);
  update public.practice_invites
    set used_at = now(), used_by = me
    where id = inv.id;
  update public.practice_spaces
    set client_user_id = me
    where id = sp.id;
  perform public.practice_record_referral(sp.user_id, 'invite', sp.id);
  return sp.id;
end $$;

create or replace function public.practice_end_space(p_space uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.practice_current_profile_id();
  sp public.practice_spaces%rowtype;
begin
  if me is null then
    raise exception 'profile missing';
  end if;
  select * into sp from public.practice_spaces where id = p_space for update;
  if not found then
    raise exception 'space missing';
  end if;
  if sp.user_id <> me and sp.client_user_id is distinct from me then
    raise exception 'not a member';
  end if;
  if sp.status = 'ended' then
    return;
  end if;
  perform set_config('practice.internal', '1', true);
  update public.practice_spaces
    set status = 'ended', ended_at = now(), ended_by = me
    where id = p_space;
end $$;

create or replace function public.practice_guide_by_code(p_code text)
returns table (
  id uuid,
  title text,
  credit text,
  original_url text,
  plan_year integer,
  share_code text,
  practitioner_user_id uuid,
  practitioner_name text
)
language sql stable security definer set search_path = '' as $$
  select g.id, g.title, pr.approved_name, g.original_url, g.plan_year, g.share_code,
    g.user_id, pr.approved_name
  from public.practice_guides g
  join public.practice_profiles pr on pr.user_id = g.user_id
  where g.share_code = p_code
    and g.published_at is not null
    and g.taken_down_at is null
    and pr.status = 'approved'
$$;

create or replace function public.practice_guide_entries_by_code(p_code text)
returns table (
  id uuid,
  occurs_on date,
  title text,
  body text
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.occurs_on, e.title, e.body
  from public.practice_guide_entries e
  join public.practice_guides g on g.id = e.guide_id
  join public.practice_profiles pr on pr.user_id = g.user_id
  where g.share_code = p_code
    and g.published_at is not null
    and g.taken_down_at is null
    and pr.status = 'approved'
  order by e.occurs_on, e.created_at
$$;

create or replace function public.practice_follow_guide(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.practice_current_profile_id();
  g public.practice_guides%rowtype;
begin
  if me is null then
    raise exception 'profile missing';
  end if;
  select gde.* into g from public.practice_guides gde
    join public.practice_profiles pr on pr.user_id = gde.user_id
    where gde.share_code = p_code
      and gde.published_at is not null
      and gde.taken_down_at is null
      and pr.status = 'approved';
  if not found then
    raise exception 'guide missing';
  end if;
  insert into public.practice_guide_follows (user_id, guide_id)
  values (me, g.id)
  on conflict (user_id, guide_id) do update
    set unfollowed_at = null, created_at = now();
  perform public.practice_record_referral(g.user_id, 'guide', g.id);
  return g.id;
end $$;

create or replace function public.practice_unfollow_guide(p_guide uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.practice_current_profile_id();
begin
  if me is null then
    raise exception 'profile missing';
  end if;
  update public.practice_guide_follows
    set unfollowed_at = now()
    where user_id = me and guide_id = p_guide and unfollowed_at is null;
end $$;

create or replace function public.practice_profile_by_code(p_code text)
returns table (
  display_name text,
  bio text,
  website_url text,
  referral_code text,
  practitioner_user_id uuid
)
language sql stable security definer set search_path = '' as $$
  select pr.approved_name, pr.bio, pr.website_url, pr.referral_code, pr.user_id
  from public.practice_profiles pr
  where pr.referral_code = p_code and pr.status = 'approved' and pr.approved_name is not null
$$;

create or replace function public.practice_record_code_referral(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  prac uuid;
begin
  select user_id into prac from public.practice_profiles
    where referral_code = p_code and status = 'approved';
  if prac is null then
    raise exception 'code missing';
  end if;
  perform public.practice_record_referral(prac, 'code', null);
end $$;

create or replace function public.practice_client_moments(p_space uuid)
returns table (
  id uuid,
  occurs_on date,
  title text,
  body text
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.occurs_on, m.title, m.body
  from public.practice_moments m
  join public.practice_spaces s on s.id = m.space_id
  where s.id = p_space
    and (
      s.user_id = public.practice_current_profile_id()
      or s.client_user_id = public.practice_current_profile_id()
    )
  order by m.occurs_on, m.created_at
$$;

create or replace function public.practice_space_for_member(p_space uuid)
returns table (
  id uuid,
  title text,
  themes text[],
  status text,
  user_id uuid,
  client_user_id uuid,
  practitioner_name text,
  practitioner_bio text,
  practitioner_url text
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.themes, s.status, s.user_id, s.client_user_id,
    pr.approved_name, pr.bio, pr.website_url
  from public.practice_spaces s
  join public.practice_profiles pr on pr.user_id = s.user_id
  where s.id = p_space
    and (
      s.user_id = public.practice_current_profile_id()
      or s.client_user_id = public.practice_current_profile_id()
    )
$$;

create or replace function public.practice_send_recap(
  p_space uuid, p_note_ids uuid[], p_covering text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.practice_current_profile_id();
  sp public.practice_spaces%rowtype;
  recap uuid;
  nid uuid;
  n public.practice_notes%rowtype;
  m public.practice_moments%rowtype;
begin
  if me is null then
    raise exception 'profile missing';
  end if;
  if p_note_ids is null or cardinality(p_note_ids) < 1 then
    raise exception 'no notes';
  end if;
  if cardinality(p_note_ids) > 40 then
    raise exception 'too many notes';
  end if;
  select * into sp from public.practice_spaces where id = p_space;
  if not found or sp.client_user_id is distinct from me then
    raise exception 'not the client';
  end if;
  if sp.status <> 'open' then
    raise exception 'space closed';
  end if;
  insert into public.practice_recaps (user_id, space_id, covering_note)
  values (me, p_space, coalesce(left(p_covering, 2000), ''))
  returning id into recap;
  foreach nid in array p_note_ids loop
    select * into n from public.practice_notes
      where id = nid and user_id = me and space_id = p_space;
    if not found then
      raise exception 'note missing';
    end if;
    select * into m from public.practice_moments
      where id = n.moment_id and space_id = p_space;
    if not found then
      raise exception 'note missing';
    end if;
    insert into public.practice_recap_items (
      user_id, recap_id, moment_id, occurs_on, moment_title, note_body
    ) values (
      me, recap, n.moment_id, m.occurs_on, m.title, n.body
    );
  end loop;
  return recap;
end $$;

create or replace function public.practice_publish_guide(p_guide uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.practice_current_profile_id();
  g public.practice_guides%rowtype;
  approved text;
begin
  if me is null then
    raise exception 'profile missing';
  end if;
  select approved_name into approved from public.practice_profiles
    where user_id = me and status = 'approved';
  if approved is null then
    raise exception 'practice not approved';
  end if;
  select * into g from public.practice_guides where id = p_guide and user_id = me for update;
  if not found then
    raise exception 'guide missing';
  end if;
  if g.taken_down_at is not null then
    raise exception 'guide taken down';
  end if;
  if not exists (select 1 from public.practice_guide_entries e where e.guide_id = g.id) then
    raise exception 'no entries';
  end if;
  perform set_config('practice.internal', '1', true);
  update public.practice_guides
    set published_at = coalesce(published_at, now()), credit = approved
    where id = g.id;
end $$;

create or replace function public.practice_request_public_name(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.practice_current_profile_id();
  cleaned text := trim(p_name);
begin
  if me is null then
    raise exception 'profile missing';
  end if;
  if cleaned is null or length(cleaned) < 1 or length(cleaned) > 80 then
    raise exception 'name invalid';
  end if;
  perform set_config('practice.internal', '1', true);
  update public.practice_profiles
    set pending_name = cleaned, updated_at = now()
    where user_id = me and status = 'approved' and approved_name is distinct from cleaned;
  if not found then
    raise exception 'name unchanged';
  end if;
end $$;

create or replace function public.practice_resubmit_application(
  p_name text, p_url text, p_note text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.practice_current_profile_id();
begin
  if me is null then
    raise exception 'profile missing';
  end if;
  perform set_config('practice.internal', '1', true);
  update public.practice_profiles
    set display_name = trim(p_name),
        website_url = nullif(trim(p_url), ''),
        bio = coalesce(p_note, ''),
        status = 'pending',
        pending_name = null,
        updated_at = now()
    where user_id = me and status in ('pending', 'declined');
  if not found then
    raise exception 'application locked';
  end if;
end $$;

alter table public.practice_profiles enable row level security;
alter table public.practice_spaces enable row level security;
alter table public.practice_moments enable row level security;
alter table public.practice_invites enable row level security;
alter table public.practice_notes enable row level security;
alter table public.practice_recaps enable row level security;
alter table public.practice_recap_items enable row level security;
alter table public.practice_guides enable row level security;
alter table public.practice_guide_entries enable row level security;
alter table public.practice_guide_follows enable row level security;
alter table public.practice_guide_reflections enable row level security;
alter table public.practice_referrals enable row level security;
alter table public.practice_opt_outs enable row level security;

drop policy if exists own_practice_profiles on public.practice_profiles;
create policy own_practice_profiles on public.practice_profiles for select to authenticated
  using (user_id = public.practice_current_profile_id());
drop policy if exists insert_practice_profiles on public.practice_profiles;
create policy insert_practice_profiles on public.practice_profiles for insert to authenticated
  with check (user_id = public.practice_current_profile_id());

drop policy if exists member_practice_spaces on public.practice_spaces;
create policy member_practice_spaces on public.practice_spaces for select to authenticated
  using (
    user_id = public.practice_current_profile_id()
    or client_user_id = public.practice_current_profile_id()
  );
drop policy if exists owner_write_practice_spaces on public.practice_spaces;
create policy owner_write_practice_spaces on public.practice_spaces for insert to authenticated
  with check (user_id = public.practice_current_profile_id());
drop policy if exists owner_update_practice_spaces on public.practice_spaces;

drop policy if exists owner_practice_moments on public.practice_moments;
create policy owner_practice_moments on public.practice_moments for select to authenticated
  using (user_id = public.practice_current_profile_id());
drop policy if exists owner_insert_practice_moments on public.practice_moments;
create policy owner_insert_practice_moments on public.practice_moments for insert to authenticated
  with check (user_id = public.practice_current_profile_id());

drop policy if exists owner_practice_invites on public.practice_invites;
create policy owner_practice_invites on public.practice_invites for select to authenticated
  using (user_id = public.practice_current_profile_id());
drop policy if exists owner_insert_practice_invites on public.practice_invites;
create policy owner_insert_practice_invites on public.practice_invites for insert to authenticated
  with check (user_id = public.practice_current_profile_id());

drop policy if exists own_practice_notes on public.practice_notes;
create policy own_practice_notes on public.practice_notes for select to authenticated
  using (user_id = public.practice_current_profile_id());
drop policy if exists client_write_practice_notes on public.practice_notes;
create policy client_write_practice_notes on public.practice_notes for insert to authenticated
  with check (
    user_id = public.practice_current_profile_id()
    and exists (
      select 1 from public.practice_spaces s
      where s.id = space_id
        and s.client_user_id = public.practice_current_profile_id()
        and s.status = 'open'
    )
  );
drop policy if exists client_update_practice_notes on public.practice_notes;
create policy client_update_practice_notes on public.practice_notes for update to authenticated
  using (user_id = public.practice_current_profile_id())
  with check (
    user_id = public.practice_current_profile_id()
    and exists (
      select 1 from public.practice_spaces s
      where s.id = space_id
        and s.client_user_id = public.practice_current_profile_id()
        and s.status = 'open'
    )
  );

drop policy if exists client_practice_recaps on public.practice_recaps;
create policy client_practice_recaps on public.practice_recaps for select to authenticated
  using (
    user_id = public.practice_current_profile_id()
    or exists (
      select 1 from public.practice_spaces s
      where s.id = space_id and s.user_id = public.practice_current_profile_id()
    )
  );

drop policy if exists client_practice_recap_items on public.practice_recap_items;
create policy client_practice_recap_items on public.practice_recap_items for select to authenticated
  using (
    user_id = public.practice_current_profile_id()
    or exists (
      select 1 from public.practice_recaps r
      join public.practice_spaces s on s.id = r.space_id
      where r.id = recap_id and s.user_id = public.practice_current_profile_id()
    )
  );

drop policy if exists own_practice_guides on public.practice_guides;
create policy own_practice_guides on public.practice_guides for select to authenticated
  using (user_id = public.practice_current_profile_id());
drop policy if exists owner_insert_practice_guides on public.practice_guides;
create policy owner_insert_practice_guides on public.practice_guides for insert to authenticated
  with check (user_id = public.practice_current_profile_id());
drop policy if exists followed_practice_guides on public.practice_guides;
create policy followed_practice_guides on public.practice_guides for select to authenticated
  using (
    published_at is not null
    and taken_down_at is null
    and exists (
      select 1 from public.practice_guide_follows f
      where f.guide_id = id
        and f.user_id = public.practice_current_profile_id()
        and f.unfollowed_at is null
    )
  );

drop policy if exists own_practice_guide_entries on public.practice_guide_entries;
create policy own_practice_guide_entries on public.practice_guide_entries for select to authenticated
  using (user_id = public.practice_current_profile_id());
drop policy if exists owner_insert_practice_guide_entries on public.practice_guide_entries;
create policy owner_insert_practice_guide_entries on public.practice_guide_entries for insert to authenticated
  with check (user_id = public.practice_current_profile_id());
drop policy if exists followed_practice_guide_entries on public.practice_guide_entries;
create policy followed_practice_guide_entries on public.practice_guide_entries for select to authenticated
  using (
    public.practice_guide_open(practice_guide_entries.guide_id)
    and exists (
      select 1 from public.practice_guide_follows f
      where f.guide_id = practice_guide_entries.guide_id
        and f.user_id = public.practice_current_profile_id()
        and f.unfollowed_at is null
    )
  );

drop policy if exists own_practice_guide_follows on public.practice_guide_follows;
create policy own_practice_guide_follows on public.practice_guide_follows for select to authenticated
  using (user_id = public.practice_current_profile_id());

drop policy if exists own_practice_guide_reflections on public.practice_guide_reflections;
create policy own_practice_guide_reflections on public.practice_guide_reflections for all to authenticated
  using (user_id = public.practice_current_profile_id())
  with check (
    user_id = public.practice_current_profile_id()
    and exists (
      select 1 from public.practice_guide_follows f
      where f.guide_id = practice_guide_reflections.guide_id
        and f.user_id = public.practice_current_profile_id()
        and f.unfollowed_at is null
    )
  );

drop policy if exists own_practice_referrals on public.practice_referrals;
create policy own_practice_referrals on public.practice_referrals for select to authenticated
  using (
    user_id = public.practice_current_profile_id()
    or practitioner_user_id = public.practice_current_profile_id()
  );

drop policy if exists own_practice_opt_outs on public.practice_opt_outs;
create policy own_practice_opt_outs on public.practice_opt_outs for insert to authenticated
  with check (user_id = public.practice_current_profile_id());
drop policy if exists read_own_practice_opt_outs on public.practice_opt_outs;
create policy read_own_practice_opt_outs on public.practice_opt_outs for select to authenticated
  using (user_id = public.practice_current_profile_id());

revoke all on public.practice_profiles, public.practice_spaces, public.practice_moments,
  public.practice_invites, public.practice_notes, public.practice_recaps, public.practice_recap_items,
  public.practice_guides, public.practice_guide_entries, public.practice_guide_follows,
  public.practice_guide_reflections, public.practice_referrals, public.practice_opt_outs
  from public, anon, authenticated;

grant select on public.practice_profiles to authenticated;
grant insert (user_id, display_name, bio, website_url, referral_code) on public.practice_profiles to authenticated;
grant select on public.practice_spaces to authenticated;
grant insert (user_id, title, themes) on public.practice_spaces to authenticated;
grant select on public.practice_moments to authenticated;
grant insert (user_id, space_id, occurs_on, title, body) on public.practice_moments to authenticated;
grant select (id, user_id, space_id, expires_at, used_at, used_by, created_at) on public.practice_invites to authenticated;
grant insert (user_id, space_id, token_hash, expires_at) on public.practice_invites to authenticated;
grant select on public.practice_notes to authenticated;
grant insert (user_id, space_id, moment_id, body, updated_at) on public.practice_notes to authenticated;
grant update (body, updated_at) on public.practice_notes to authenticated;
grant select on public.practice_recaps, public.practice_recap_items to authenticated;
grant select on public.practice_guides to authenticated;
grant insert (user_id, title, original_url, plan_year, share_code) on public.practice_guides to authenticated;
grant select, insert, update, delete on public.practice_guide_entries to authenticated;
grant select on public.practice_guide_follows to authenticated;
grant select, insert, update, delete on public.practice_guide_reflections to authenticated;
grant select on public.practice_referrals to authenticated;
grant select, insert on public.practice_opt_outs to authenticated;

grant all on public.practice_profiles, public.practice_spaces, public.practice_moments,
  public.practice_invites, public.practice_notes, public.practice_recaps, public.practice_recap_items,
  public.practice_guides, public.practice_guide_entries, public.practice_guide_follows,
  public.practice_guide_reflections, public.practice_referrals, public.practice_opt_outs
  to service_role;

revoke all on function public.practice_current_profile_id() from public, anon;
revoke all on function public.practice_is_approved(uuid) from public, anon;
revoke all on function public.practice_guide_open(uuid) from public, anon;
revoke all on function public.practice_record_referral(uuid, text, uuid) from public, anon;
revoke all on function public.practice_invite_preview(text) from public, anon;
revoke all on function public.practice_accept_invite(text) from public, anon;
revoke all on function public.practice_end_space(uuid) from public, anon;
revoke all on function public.practice_guide_by_code(text) from public, anon;
revoke all on function public.practice_guide_entries_by_code(text) from public, anon;
revoke all on function public.practice_follow_guide(text) from public, anon;
revoke all on function public.practice_unfollow_guide(uuid) from public, anon;
revoke all on function public.practice_profile_by_code(text) from public, anon;
revoke all on function public.practice_record_code_referral(text) from public, anon;
revoke all on function public.practice_client_moments(uuid) from public, anon;
revoke all on function public.practice_space_for_member(uuid) from public, anon;
revoke all on function public.practice_send_recap(uuid, uuid[], text) from public, anon;
revoke all on function public.practice_publish_guide(uuid) from public, anon;
revoke all on function public.practice_request_public_name(text) from public, anon;
revoke all on function public.practice_resubmit_application(text, text, text) from public, anon;

grant execute on function public.practice_current_profile_id() to authenticated;
grant execute on function public.practice_guide_open(uuid) to authenticated;
grant execute on function public.practice_is_approved(uuid) to authenticated;
grant execute on function public.practice_invite_preview(text) to authenticated;
grant execute on function public.practice_accept_invite(text) to authenticated;
grant execute on function public.practice_end_space(uuid) to authenticated;
grant execute on function public.practice_guide_by_code(text) to authenticated;
grant execute on function public.practice_guide_entries_by_code(text) to authenticated;
grant execute on function public.practice_follow_guide(text) to authenticated;
grant execute on function public.practice_unfollow_guide(uuid) to authenticated;
grant execute on function public.practice_profile_by_code(text) to authenticated;
grant execute on function public.practice_record_code_referral(text) to authenticated;
grant execute on function public.practice_client_moments(uuid) to authenticated;
grant execute on function public.practice_space_for_member(uuid) to authenticated;
grant execute on function public.practice_send_recap(uuid, uuid[], text) to authenticated;
grant execute on function public.practice_publish_guide(uuid) to authenticated;
grant execute on function public.practice_request_public_name(text) to authenticated;
grant execute on function public.practice_resubmit_application(text, text, text) to authenticated;

notify pgrst, 'reload schema';
commit;
