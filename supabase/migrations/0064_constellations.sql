begin;
alter table public.personal_moments drop constraint personal_moments_kind_check;
alter table public.personal_moments add constraint personal_moments_kind_check
 check(kind in ('Observation','Milestone','Transit','Chapter','Question','Constellation'));

-- Save the collection and every membership in one transaction. Link policies validate both ends.
create function public.save_constellation(p_title text,p_day date,p_topics text[]) returns uuid
 language plpgsql security invoker set search_path='' as $$
declare owner_id uuid; moment_id uuid;
begin
 select id into strict owner_id from public.user_profiles where clerk_user_id=public.app_current_clerk_user_id();
 if p_topics is null or cardinality(p_topics) not between 1 and 36
 or exists(select 1 from unnest(p_topics) t where t is null or t not like 'topic:%') then
   raise exception 'Choose between 1 and 36 topics';
 end if;
 insert into public.personal_moments(user_id,kind,title,day)
 values(owner_id,'Constellation',btrim(p_title),p_day) returning id into moment_id;
 insert into public.personal_connections(user_id,a,b)
 select owner_id,'moment:'||moment_id,t from unnest(p_topics) t;
 return moment_id;
end $$;
revoke all on function public.save_constellation(text,date,text[]) from public;
grant execute on function public.save_constellation(text,date,text[]) to authenticated;
commit;
