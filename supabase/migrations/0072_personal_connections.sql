begin;

create table public.personal_moments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  kind text not null check(kind in ('Observation','Milestone','Transit','Chapter','Question')),
  title text not null check(length(trim(title)) between 1 and 180),
  day date not null,
  energy smallint check(energy between 1 and 5),
  created_at timestamptz not null default now()
);
create index personal_moments_by_day on public.personal_moments(user_id,day desc);
alter table public.personal_moments enable row level security;
create policy own_moments on public.personal_moments for all to authenticated
 using(user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id()));
grant select,insert,delete on public.personal_moments to authenticated;

-- A live catalogue. No copies of journal bodies, forecast notes or conversation text.
create view public.connection_items with (security_invoker=true) as
 select user_id, 'forecast:'||id as key, title||' · '||astrologer as label, starts as day, cadence as detail
 from public.forecasts
 union all select user_id,'entry:'||id,coalesce(nullif(trim(title),''),'Journal entry'),entry_date,
 concat_ws(' · ',lunar_phase,lunar_sign) from public.journal_entries where include_in_insights
 union all select user_id,'capture:'||id,'Saved conversation',created_at::date,to_char(created_at at time zone 'UTC','HH24:MI "UTC"')
 from public.oracle_captures where include_in_insights
 union all select user_id,'pattern:'||id,pattern_key,last_seen::date,pattern_type::text from public.user_pattern_insights
 union all select t.user_id,'topic:'||t.kind||':'||t.label,replace(t.label,'-',' '),max(c.created_at)::date,t.kind::text
 from public.capture_topics t join public.oracle_captures c on c.id=t.capture_id and c.user_id=t.user_id
 where c.include_in_insights group by t.user_id,t.kind,t.label
 union all select user_id,'moment:'||id,title,day,kind from public.personal_moments;
grant select on public.connection_items to authenticated;

alter table public.forecast_links rename to personal_connections;
alter table public.personal_connections add column a text, add column b text,
 add column created_at timestamptz default now() not null;
update public.personal_connections set a='forecast:'||forecast_id,b=kind||':'||target;
alter table public.personal_connections drop column forecast_id, drop column kind, drop column target,
 alter column a set not null, alter column b set not null,
 add foreign key(user_id) references public.user_profiles(id) on delete cascade,
 add check(a<>b and length(a)<=300 and length(b)<=300);
create unique index one_personal_connection on public.personal_connections(user_id,least(a,b),greatest(a,b));
create index personal_connections_a on public.personal_connections(user_id,a);
create index personal_connections_b on public.personal_connections(user_id,b);
drop policy own_links on public.personal_connections;
revoke update on public.personal_connections from authenticated;
create policy own_connections on public.personal_connections for all to authenticated
 using(user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id())
 and exists(select from public.connection_items i where i.user_id=personal_connections.user_id and i.key=a)
 and exists(select from public.connection_items i where i.user_id=personal_connections.user_id and i.key=b));

-- Consent changes immediately hide links through the live catalogue. Deletions remove direct links.
create function public.remove_personal_connections() returns trigger language plpgsql security definer
 set search_path='' as $$
declare endpoint text := tg_argv[0]||':'||old.id;
begin
 delete from public.personal_connections where user_id=old.user_id and (a=endpoint or b=endpoint);
 return old;
end $$;
revoke all on function public.remove_personal_connections() from public;
create trigger forget_forecast after delete on public.forecasts for each row execute function public.remove_personal_connections('forecast');
create trigger forget_entry after delete on public.journal_entries for each row execute function public.remove_personal_connections('entry');
create trigger forget_capture after delete on public.oracle_captures for each row execute function public.remove_personal_connections('capture');
create trigger forget_pattern after delete on public.user_pattern_insights for each row execute function public.remove_personal_connections('pattern');
create trigger forget_moment after delete on public.personal_moments for each row execute function public.remove_personal_connections('moment');
commit;
