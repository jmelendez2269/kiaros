begin;
alter table public.personal_moments drop constraint personal_moments_kind_check;
alter table public.personal_moments add constraint personal_moments_kind_check
 check(kind in ('Observation','Milestone','Transit','Chapter','Question','Constellation','Study'));
alter table public.personal_moments add unique(user_id,id);

-- Only the question and start date appear in Connections. The observations stay here.
create table public.personal_studies (
 id uuid primary key,
 user_id uuid not null,
 condition_type text not null check(condition_type in ('lunar_sign','lunar_phase','retrograde','aspect')),
 condition_key text not null check(length(condition_key) between 1 and 90),
 direction text not null check(direction in ('more','less')),
 natal_degrees double precision,
 check((condition_type='aspect')=(natal_degrees is not null)),
 started date not null,
 finished date check(finished>=started),
 created_at timestamptz not null default now(),
 unique(user_id,id),
 foreign key(user_id,id) references public.personal_moments(user_id,id) on delete cascade
);
create table public.study_observations (
 user_id uuid not null,
 study_id uuid not null,
 day date not null,
 outcome text not null check(outcome in ('yes','no','unsure')),
 note text not null default '' check(length(note)<=1000),
 matched boolean not null,
 primary key(user_id,study_id,day),
 foreign key(user_id,study_id) references public.personal_studies(user_id,id) on delete cascade
);
alter table public.personal_studies enable row level security;
alter table public.study_observations enable row level security;
create policy own_studies on public.personal_studies for all to authenticated
 using(user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id()));
create policy own_observations on public.study_observations for all to authenticated
 using(user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id()))
 with check(user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id())
 and exists(select from public.personal_studies s where s.id=study_id and s.user_id=study_observations.user_id and s.finished is null and day>=s.started and day<=current_date+1));
revoke all on public.personal_studies,public.study_observations from anon,authenticated;
grant select,insert,update(finished) on public.personal_studies to authenticated;
grant select,insert,update,delete on public.study_observations to authenticated;

create function public.start_study(p_title text,p_type text,p_key text,p_direction text,p_start date,p_pattern uuid default null,p_natal double precision default null)
 returns uuid language plpgsql security invoker set search_path='' as $$
declare owner_id uuid; mid uuid;
begin
 select id into strict owner_id from public.user_profiles where clerk_user_id=public.app_current_clerk_user_id();
 insert into public.personal_moments(user_id,kind,title,day) values(owner_id,'Study',trim(p_title),p_start) returning id into mid;
 insert into public.personal_studies(id,user_id,condition_type,condition_key,direction,started,natal_degrees)
 values(mid,owner_id,p_type,p_key,p_direction,p_start,p_natal);
 if p_pattern is not null then
 insert into public.personal_connections(user_id,a,b) values(owner_id,'moment:'||mid,'pattern:'||p_pattern);
 end if;
 return mid;
end $$;
revoke all on function public.start_study(text,text,text,text,date,uuid,double precision) from public;
grant execute on function public.start_study(text,text,text,text,date,uuid,double precision) to authenticated;
commit;
