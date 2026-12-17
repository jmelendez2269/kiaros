begin;
alter table public.forecasts add column outcome text check(outcome in ('strong','partial','different','none','early')),
 add column reviewed_on date;

create table public.forecast_reviews (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null,
 forecast_id uuid not null,
 reviewed_on date,
 outcome text check(outcome in ('strong','partial','different','none','early')),
 reflection text not null check(length(reflection)<=4000),
 created_at timestamptz not null default now(),
 foreign key(user_id,forecast_id) references public.forecasts(user_id,id) on delete cascade
);
create index forecast_review_order on public.forecast_reviews(user_id,forecast_id,created_at desc);
alter table public.forecast_reviews enable row level security;
create policy own_forecast_reviews on public.forecast_reviews for all to authenticated
 using(user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id()));
revoke all on public.forecast_reviews from public,anon,authenticated;
grant select,insert,delete on public.forecast_reviews to authenticated;

-- Preserve earlier reflections without inventing a date or a verdict.
insert into public.forecast_reviews(user_id,forecast_id,reflection)
 select user_id,id,reflection from public.forecasts where trim(reflection)<>'';

create function public.record_forecast_review() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.reviewed_on is null and new.outcome is null and new.reflection='' then
   delete from public.forecast_reviews where user_id=new.user_id and forecast_id=new.id;
 elsif (new.reviewed_on,new.outcome,new.reflection) is distinct from (old.reviewed_on,old.outcome,old.reflection) then
   insert into public.forecast_reviews(user_id,forecast_id,reviewed_on,outcome,reflection)
    values(new.user_id,new.id,new.reviewed_on,new.outcome,new.reflection);
 end if;
 return new;
end $$;
create trigger record_forecast_review after update of reviewed_on,outcome,reflection on public.forecasts
 for each row execute function public.record_forecast_review();
commit;
