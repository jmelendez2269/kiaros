begin;
-- Independent passage snapshots preserve context after the source text is edited.
create table public.forecast_passage_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  forecast_id uuid not null,
  passage text not null check (length(trim(passage)) between 1 and 4000),
  reviewed_on date not null,
  outcome text check(outcome in ('strong','partial','different','none','early')),
  reflection text not null check(length(reflection)<=4000),
  check(outcome is not null or length(trim(reflection))>0),
  created_at timestamptz not null default now(),
  foreign key(user_id,forecast_id) references public.forecasts(user_id,id) on delete cascade
);
create index forecast_passage_order on public.forecast_passage_reviews(user_id,forecast_id,created_at desc,id);
alter table public.forecast_passage_reviews enable row level security;
create policy own_passage_reviews on public.forecast_passage_reviews for all to authenticated
 using(user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id()));
revoke all on public.forecast_passage_reviews from public,anon,authenticated;
grant select,insert,delete on public.forecast_passage_reviews to authenticated;

-- Copy only the member's explicitly supplied discovery. No review or passage is copied.
create function public.link_forecast_discovery(p_forecast uuid,p_title text,p_day date)
 returns uuid language plpgsql security invoker set search_path='' as $$
declare owner_id uuid; mid uuid;
begin
  select user_id into strict owner_id from public.forecasts where id=p_forecast and user_id in
   (select id from public.user_profiles where clerk_user_id=public.app_current_clerk_user_id());
  insert into public.personal_moments(user_id,kind,title,day)
   values(owner_id,'Observation',trim(p_title),p_day) returning id into mid;
  insert into public.personal_connections(user_id,a,b)
   values(owner_id,'forecast:'||p_forecast,'moment:'||mid);
  return mid;
end $$;
revoke all on function public.link_forecast_discovery(uuid,text,date) from public;
grant execute on function public.link_forecast_discovery(uuid,text,date) to authenticated;
notify pgrst,'reload schema';
commit;
