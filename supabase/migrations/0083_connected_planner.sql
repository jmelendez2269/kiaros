-- 0083: one forecast flow, journal themes and sharing choices.
-- Additive: existing rows and the code already deployed keep working.
begin;

-- 1. Link each followed forecast to its entry in the forecast library.
alter table public.followed_forecasts
  alter column video_id drop not null,
  add column library_id uuid,
  add column cadence text not null default 'Year' check (cadence in ('Week','Month','Year')),
  add column starts date,
  add column ends date,
  add constraint followed_forecasts_span check ((starts is null) = (ends is null) and (ends is null or ends >= starts)),
  add constraint followed_forecasts_library_fk foreign key (user_id, library_id)
    references public.forecasts(user_id, id) on delete set null (library_id),
  add constraint followed_forecasts_library_unique unique (user_id, library_id);

alter table public.forecast_moments
  add column theme text check (theme in ('Creativity','Work','Relationships','Boundaries','Energy','Emotions')),
  add column timed boolean not null default true,
  add column for_sign text check (length(for_sign) <= 20),
  add constraint forecast_moments_owner_unique unique (user_id, id);

-- What happened with one topic lives beside the library's other passage reviews.
alter table public.forecast_passage_reviews
  add column moment_id uuid,
  add constraint forecast_passage_reviews_moment_fk foreign key (user_id, moment_id)
    references public.forecast_moments(user_id, id) on delete set null (moment_id);
create index forecast_passage_moment on public.forecast_passage_reviews(user_id, moment_id) where moment_id is not null;

-- 0061-0063 relied on default privileges. Members read; API routes write.
revoke all on public.followed_forecasts, public.forecast_moments, public.forecast_comparisons from anon, authenticated;
grant select on public.followed_forecasts, public.forecast_moments, public.forecast_comparisons to authenticated;
grant select, insert, update, delete on public.followed_forecasts, public.forecast_moments, public.forecast_comparisons,
  public.forecasts, public.forecast_reviews, public.forecast_passage_reviews,
  public.personal_moments, public.personal_connections, public.personal_studies, public.study_observations to service_role;

-- 2. Individual forecast topics can be connected. Only topics of forecasts
-- linked to the library appear, so nothing changes for the code deployed now.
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
 union all select m.user_id,'take:'||m.id,m.title||' · '||f.channel_name,m.period_start,coalesce(m.theme,'Forecast topic')
 from public.forecast_moments m join public.followed_forecasts f on f.id=m.forecast_id and f.user_id=m.user_id
 where f.library_id is not null
 ) s
 where s.user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id());
grant select on public.connection_items to authenticated;
create trigger forget_take after delete on public.forecast_moments
 for each row execute function public.remove_personal_connections('take');

-- 3. Self-discovery: a reflective mode for slow transits, and per-question sharing.
alter table public.personal_studies
  add column mode text not null default 'compare' check (mode in ('compare','reflect')),
  add column shared boolean not null default false;
grant update (mode, shared) on public.personal_studies to authenticated;

-- 4. Whether credited forecast takes reach Stelloquy and look backs.
create table public.context_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  include_forecasts boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.context_preferences enable row level security;
create policy own_context_preferences on public.context_preferences for all to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));
revoke all on public.context_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.context_preferences to authenticated, service_role;

-- 5. Themes and a short title read once from each included journal entry.
create table public.journal_entry_themes (
  entry_id uuid primary key references public.journal_entries(id) on delete cascade,
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 80),
  themes text[] not null default '{}'
    check (themes <@ array['Creativity','Work','Relationships','Boundaries','Energy','Emotions']),
  created_at timestamptz not null default now()
);
create index journal_entry_themes_user on public.journal_entry_themes(user_id);

-- Suggested Self-discovery wording, tied to the entries it was written from.
create table public.study_wordings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  condition_type text not null,
  condition_key text not null,
  theme text not null,
  question text not null check (length(trim(question)) between 1 and 180),
  entry_ids uuid[] not null check (cardinality(entry_ids) between 1 and 12),
  created_at timestamptz not null default now(),
  unique (user_id, condition_type, condition_key, theme)
);

alter table public.journal_entry_themes enable row level security;
alter table public.study_wordings enable row level security;
create policy own_entry_themes on public.journal_entry_themes for select to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id())
    and exists (select from public.journal_entries j where j.id = entry_id and j.include_in_insights));
create policy own_study_wordings on public.study_wordings for select to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));
revoke all on public.journal_entry_themes, public.study_wordings from public, anon, authenticated;
grant select on public.journal_entry_themes, public.study_wordings to authenticated;
grant select, insert, update, delete on public.journal_entry_themes, public.study_wordings to service_role;

-- Consent can be withdrawn while a reading is in flight: check again on write.
create function public.guard_entry_themes() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.journal_entries j
    where j.id = new.entry_id and j.user_id = new.user_id and j.include_in_insights for share;
  if not found then raise exception 'Journal entry is not included in insights' using errcode = '23514'; end if;
  return new;
end $$;
create trigger guard_entry_themes before insert or update on public.journal_entry_themes
  for each row execute function public.guard_entry_themes();

create function public.guard_study_wording() returns trigger language plpgsql security definer set search_path='' as $$
declare allowed integer;
begin
  select count(*) into allowed from (select 1 from public.journal_entries j
    where j.id = any(new.entry_ids) and j.user_id = new.user_id and j.include_in_insights for share) ok;
  if allowed <> (select count(distinct e) from unnest(new.entry_ids) e) then
    raise exception 'Journal entry is not included in insights' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger guard_study_wording before insert or update on public.study_wordings
  for each row execute function public.guard_study_wording();

-- Withdrawn consent, edited text or deletion removes what was derived.
create function public.forget_entry_themes() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op = 'UPDATE' and new.include_in_insights
     and (new.title, new.body) is not distinct from (old.title, old.body) then
    return new;
  end if;
  delete from public.journal_entry_themes where entry_id = old.id;
  delete from public.study_wordings where user_id = old.user_id and old.id = any(entry_ids);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger forget_entry_themes after update of include_in_insights, title, body on public.journal_entries
  for each row execute function public.forget_entry_themes();
create trigger forget_deleted_entry_themes after delete on public.journal_entries
  for each row execute function public.forget_entry_themes();
revoke all on function public.guard_entry_themes(), public.guard_study_wording(), public.forget_entry_themes() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- ROLLBACK (manual): restore connection_items from 0073, drop the triggers,
-- functions, tables and columns added here, and delete followed_forecasts
-- rows without a video_id before restoring NOT NULL.
