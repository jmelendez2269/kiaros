begin;
-- Enforce the owner even when a source has a more permissive read policy.
create or replace view public.connection_items with (security_invoker=true) as
 select s.* from (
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
 union all select user_id,'moment:'||id,title,day,kind from public.personal_moments
 ) s
 where s.user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id());
grant select on public.connection_items to authenticated;
-- Resolve the visible set once per query rather than rescanning every source per link.
drop policy own_connections on public.personal_connections;
create policy own_connections on public.personal_connections for all to authenticated
 using(user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id())
 and (user_id,a) in (select user_id,key from public.connection_items)
 and (user_id,b) in (select user_id,key from public.connection_items));

-- A topic may be supported by several captures. Remove its connections only when the last tag disappears.
create function public.forget_unreferenced_topic() returns trigger language plpgsql security definer
 set search_path='' as $$
declare endpoint text := 'topic:'||old.kind||':'||old.label;
begin
 if not exists(select from public.capture_topics where user_id=old.user_id and kind=old.kind and label=old.label) then
   delete from public.personal_connections where user_id=old.user_id and (a=endpoint or b=endpoint);
 end if;
 return old;
end $$;
revoke all on function public.forget_unreferenced_topic() from public;
create trigger forget_topic after delete or update of kind,label on public.capture_topics
 for each row execute function public.forget_unreferenced_topic();
commit;
