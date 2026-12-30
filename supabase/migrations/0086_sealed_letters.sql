-- 0086: letters a member seals until a sky returns. Private to the member and
-- never read by Insights or Stelloquy. Turn on with KIAROS_SEALED_LETTERS=true.
begin;

create table if not exists public.sealed_letters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  title text check (title is null or length(title) between 1 and 80),
  body text not null check (length(trim(body)) >= 1 and length(body) <= 10000),
  sealed_on date not null,
  sealed_sky text not null check (length(sealed_sky) <= 120),
  opens_on date not null,
  opens_under text not null check (length(opens_under) <= 120),
  opened_at timestamptz,
  created_at timestamptz not null default now(),
  check (opens_on > sealed_on)
);
create index if not exists sealed_letters_user on public.sealed_letters(user_id, opens_on);

alter table public.sealed_letters enable row level security;
drop policy if exists own_sealed_letters on public.sealed_letters;
create policy own_sealed_letters on public.sealed_letters for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()))
  with check (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

-- The words stay out of reach until the letter is opened.
revoke all on public.sealed_letters from public, anon, authenticated;
grant select (id, user_id, title, sealed_on, sealed_sky, opens_on, opens_under, opened_at, created_at),
  insert (user_id, title, body, sealed_on, sealed_sky, opens_on, opens_under),
  delete on public.sealed_letters to authenticated;
grant all on public.sealed_letters to service_role;

-- opens_on is the member's local date, so the furthest-ahead time zone is the limit here.
create or replace function public.open_sealed_letter(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare words text;
begin
  update public.sealed_letters l set opened_at = coalesce(l.opened_at, now())
    where l.id = p_id and l.opens_on <= (now() at time zone 'Etc/GMT-14')::date
      and l.user_id in (select p.id from public.user_profiles p where p.clerk_user_id = public.app_current_clerk_user_id())
    returning l.body into words;
  return words;
end $$;

create or replace function public.opened_letter_bodies() returns table (id uuid, body text)
language sql stable security definer set search_path='' as $$
  select l.id, l.body from public.sealed_letters l
    where l.opened_at is not null
      and l.user_id in (select p.id from public.user_profiles p where p.clerk_user_id = public.app_current_clerk_user_id())
$$;

revoke all on function public.open_sealed_letter(uuid), public.opened_letter_bodies() from public, anon;
grant execute on function public.open_sealed_letter(uuid), public.opened_letter_bodies() to authenticated;

notify pgrst, 'reload schema';
commit;
