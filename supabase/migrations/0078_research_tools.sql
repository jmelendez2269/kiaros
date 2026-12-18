begin;
alter table public.personal_studies
 drop constraint personal_studies_direction_check,
 add check(direction in ('more','less','unknown')),
 add column metric text not null default 'binary',
 add column threshold integer,
 add column conclusion text not null default '' check(length(conclusion)<=180),
 add check((metric='binary' and threshold is null) or
 (threshold is not null and threshold between 1 and
 case metric when 'minutes' then 1440 when 'count' then 1000000 when 'rating' then 5 when 'energy' then 5 when 'mood' then 5 else 0 end));
alter table public.study_observations add column value integer check(value between 0 and 1000000);
grant update(conclusion) on public.personal_studies to authenticated;

create function public.start_research(p_title text,p_type text,p_key text,p_direction text,p_start date,p_pattern uuid,p_natal double precision,p_metric text,p_threshold integer)
 returns uuid language plpgsql security invoker set search_path='' as $$
declare owner_id uuid; mid uuid;
begin
 select id into strict owner_id from public.user_profiles where clerk_user_id=public.app_current_clerk_user_id();
 insert into public.personal_moments(user_id,kind,title,day) values(owner_id,'Study',trim(p_title),p_start) returning id into mid;
 insert into public.personal_studies(id,user_id,condition_type,condition_key,direction,started,natal_degrees,metric,threshold)
 values(mid,owner_id,p_type,p_key,p_direction,p_start,p_natal,p_metric,p_threshold);
 if p_pattern is not null then
 insert into public.personal_connections(user_id,a,b) values(owner_id,'moment:'||mid,'pattern:'||p_pattern);
 end if;
 return mid;
end $$;
create function public.share_research(p_id uuid,p_day date)
 returns uuid language plpgsql security invoker set search_path='' as $$
declare s public.personal_studies; mid uuid;
begin
 select * into strict s from public.personal_studies where id=p_id and user_id in
 (select id from public.user_profiles where clerk_user_id=public.app_current_clerk_user_id());
 insert into public.personal_moments(user_id,kind,title,day) values(s.user_id,'Observation',s.conclusion,p_day) returning id into mid;
 insert into public.personal_connections(user_id,a,b) values(s.user_id,'moment:'||p_id,'moment:'||mid);
 return mid;
end $$;
revoke all on function public.start_research(text,text,text,text,date,uuid,double precision,text,integer), public.share_research(uuid,date) from public;
grant execute on function public.start_research(text,text,text,text,date,uuid,double precision,text,integer), public.share_research(uuid,date) to authenticated;
notify pgrst,'reload schema';
commit;
