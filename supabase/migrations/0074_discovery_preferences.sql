begin;
-- A preference references a digest, never a journal title, prompt or topic.
create table public.discovery_preferences (
 user_id uuid not null references public.user_profiles(id) on delete cascade,
 discovery_id text not null check(discovery_id ~ '^[0-9a-f]{64}$'),
 choice text not null check(choice in ('pin','later','hide')),
 revisit date,
 primary key(user_id,discovery_id),
 check((choice='later')=(revisit is not null))
);
alter table public.discovery_preferences enable row level security;
create policy own_discovery_preferences on public.discovery_preferences for all to authenticated
 using (user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id()));
grant select,insert,update,delete on public.discovery_preferences to authenticated;

-- One row per eligible entry even when several aspects occurred on that date.
create view public.connection_skies with (security_invoker=true) as
 select j.id,j.entry_date,j.lunar_phase,j.lunar_sign,
 coalesce(array_agg(distinct a.aspect_key order by a.aspect_key) filter(where a.aspect_key is not null),'{}') aspects
 from public.journal_entries j
 left join public.journal_entry_aspects a on a.user_id=j.user_id and a.journal_entry_id=j.id and a.entry_date=j.entry_date
 where j.include_in_insights and j.user_id in
 (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id())
 group by j.id,j.entry_date,j.lunar_phase,j.lunar_sign;
grant select on public.connection_skies to authenticated;
commit;
