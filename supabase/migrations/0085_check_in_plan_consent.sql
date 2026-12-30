-- 0085: whether check-ins and plans reach Insights, reviews and Stelloquy.
-- Additive: both stay included until a member turns them off.
begin;

alter table public.context_preferences
  add column if not exists include_check_ins boolean not null default true,
  add column if not exists include_plans boolean not null default true;

-- Removing the row would quietly turn both back on.
revoke delete on public.context_preferences from authenticated;

-- Journal entries carry the day's check-in mood only while check-ins are shared.
create or replace function public.guard_entry_mood() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.mood_tag is not null and exists (
    select from public.context_preferences c where c.user_id = new.user_id and not c.include_check_ins
  ) then
    new.mood_tag := null;
  end if;
  return new;
end $$;
drop trigger if exists guard_entry_mood on public.journal_entries;
create trigger guard_entry_mood before insert or update of mood_tag on public.journal_entries
  for each row execute function public.guard_entry_mood();

-- Withdrawing either source removes what was generated from it, in the same transaction.
create or replace function public.context_consent_changed() returns trigger language plpgsql security definer set search_path='' as $$
declare
  had_check_ins boolean := true;
  had_plans boolean := true;
begin
  if tg_op = 'UPDATE' then
    had_check_ins := old.include_check_ins;
    had_plans := old.include_plans;
  end if;
  if had_check_ins = new.include_check_ins and had_plans = new.include_plans then return new; end if;

  if had_check_ins and not new.include_check_ins then
    update public.journal_entries set mood_tag = null where user_id = new.user_id and mood_tag is not null;
  elsif new.include_check_ins and not had_check_ins then
    update public.journal_entries j set mood_tag = d.mood_tag from public.daily_logs d
      where j.user_id = new.user_id and d.user_id = new.user_id and d.log_date = j.entry_date and d.mood_tag is not null;
  end if;

  if (had_check_ins and not new.include_check_ins) or (had_plans and not new.include_plans) then
    delete from public.period_reviews where user_id = new.user_id;
    delete from public.sky_cycle_reviews where user_id = new.user_id;
    -- Older look backs live inside quarterly_reviews. Rows that only held them go; authored rows keep their words.
    delete from public.quarterly_reviews
      where user_id = new.user_id and jsonb_typeof(stats_snapshot) = 'object' and stats_snapshot ? 'periodReviewCache'
        and completed_at is null and coalesce(trim(pivots), '') = '' and coalesce(trim(next_quarter_intentions), '') = ''
        and coalesce(wins, '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb)
        and coalesce(challenges, '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb);
    update public.quarterly_reviews
      set ai_summary = null,
          stats_snapshot = case when jsonb_typeof(stats_snapshot) = 'object'
            then stats_snapshot - 'periodReviewCache' - 'daily_logs_count' - 'goal_linked_tasks_completed'
            else stats_snapshot end
      where user_id = new.user_id;
  end if;

  perform public.invalidate_reflections(new.user_id);
  return new;
end $$;
drop trigger if exists context_consent_changed on public.context_preferences;
create trigger context_consent_changed after insert or update on public.context_preferences
  for each row execute function public.context_consent_changed();

revoke all on function public.guard_entry_mood(), public.context_consent_changed() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
