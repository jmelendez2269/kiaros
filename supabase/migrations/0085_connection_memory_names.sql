-- 0085: connection memories use the member's own words.
-- Untitled journal entries and saved conversations were labelled
-- "Journal entry" and "Saved conversation". The view now prefers a real
-- title, then a short excerpt of the entry or the saved words.
-- Do not apply this until the member confirms the schema change.

begin;

create or replace function public.connection_memory_label(raw_title text, raw_body text, fallback text)
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(
      case
        when lower(trim(coalesce(raw_title, ''))) in (
          '', 'journal entry', 'untitled', 'untitled entry', 'saved conversation'
        ) then ''
        else trim(raw_title)
      end,
      ''
    ),
    nullif(left(regexp_replace(trim(coalesce(raw_body, '')), '[[:space:]]+', ' ', 'g'), 72), ''),
    fallback
  );
$$;

revoke all on function public.connection_memory_label(text, text, text) from public, anon;
grant execute on function public.connection_memory_label(text, text, text) to authenticated;

create or replace view public.connection_items with (security_invoker=true) as
 select s.* from (
 select user_id, 'forecast:'||id as key, title||' · '||astrologer as label, starts as day, cadence as detail
 from public.forecasts
 union all select user_id,'entry:'||id, public.connection_memory_label(title, body, 'Journal entry'), entry_date,
 concat_ws(' · ',lunar_phase,lunar_sign) from public.journal_entries where include_in_insights
 union all select user_id,'capture:'||id, public.connection_memory_label(null, captured_text, 'Saved conversation'), created_at::date, to_char(created_at at time zone 'UTC','HH24:MI "UTC"')
 from public.oracle_captures where include_in_insights
 union all select user_id,'pattern:'||id,pattern_key,last_seen::date,pattern_type::text from public.user_pattern_insights
 union all select t.user_id,'topic:'||t.kind||':'||t.label,replace(t.label,'-',' '),max(c.created_at)::date,t.kind::text
 from public.capture_topics t join public.oracle_captures c on c.id=t.capture_id and c.user_id=t.user_id
 where c.include_in_insights group by t.user_id,t.kind,t.label
 union all select user_id,'moment:'||id,title,day,kind from public.personal_moments
 union all select m.user_id,'take:'||m.id,m.title||' · '||f.channel_name,m.period_start,coalesce(m.theme,'Forecast topic')
 from public.forecast_moments m join public.followed_forecasts f on f.id=m.forecast_id and f.user_id=m.user_id
 where f.library_id is not null
 ) s
 where s.user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id());

grant select on public.connection_items to authenticated;

commit;
