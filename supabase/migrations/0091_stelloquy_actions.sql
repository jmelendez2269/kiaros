-- 0091: Stelloquy action proposals. Members can read their rows.
-- Writes go through narrow security definer functions.
-- Turn on with KIAROS_STELLOQUY_ACTIONS=true.
begin;

create table if not exists public.stelloquy_action_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  kind text not null check (kind in ('planner', 'year_rework')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists stelloquy_action_proposals_user
  on public.stelloquy_action_proposals(user_id, created_at desc);

create table if not exists public.stelloquy_set_aside_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  proposal_id uuid references public.stelloquy_action_proposals(id) on delete set null,
  plan_item_id uuid not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  restored_at timestamptz
);
create index if not exists stelloquy_set_aside_items_user
  on public.stelloquy_set_aside_items(user_id, created_at desc);

alter table public.stelloquy_action_proposals enable row level security;
alter table public.stelloquy_set_aside_items enable row level security;

drop policy if exists own_stelloquy_action_proposals on public.stelloquy_action_proposals;
create policy own_stelloquy_action_proposals on public.stelloquy_action_proposals
  for select to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

drop policy if exists own_stelloquy_set_aside_items on public.stelloquy_set_aside_items;
create policy own_stelloquy_set_aside_items on public.stelloquy_set_aside_items
  for select to authenticated
  using (user_id in (select id from public.user_profiles where clerk_user_id = app_current_clerk_user_id()));

revoke all on public.stelloquy_action_proposals from public, anon, authenticated;
revoke all on public.stelloquy_set_aside_items from public, anon, authenticated;
grant select on public.stelloquy_action_proposals to authenticated;
grant select on public.stelloquy_set_aside_items to authenticated;
grant all on public.stelloquy_action_proposals to service_role;
grant all on public.stelloquy_set_aside_items to service_role;

create or replace function public.stelloquy_planner_payload_ok(p_payload jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  change jsonb;
begin
  if jsonb_typeof(p_payload->'changes') <> 'array'
     or jsonb_array_length(p_payload->'changes') < 1
     or jsonb_array_length(p_payload->'changes') > 5 then
    return false;
  end if;
  for change in select value from jsonb_array_elements(p_payload->'changes')
  loop
    if change->>'action' = 'add' then
      if coalesce(change->>'title', '') = '' or coalesce(change->>'itemDate', '') !~ '^\d{4}-\d{2}-\d{2}$' then
        return false;
      end if;
    elsif change->>'action' = 'move' then
      if coalesce(change->>'itemId', '') !~* '^[0-9a-f-]{36}$' or coalesce(change->>'itemDate', '') !~ '^\d{4}-\d{2}-\d{2}$' then
        return false;
      end if;
    elsif change->>'action' = 'set_aside' then
      if coalesce(change->>'itemId', '') !~* '^[0-9a-f-]{36}$' then
        return false;
      end if;
    else
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create or replace function public.stelloquy_rework_payload_ok(p_payload jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  patch jsonb;
begin
  if coalesce(p_payload->>'planYear', '') !~ '^\d{4}$'
     or jsonb_typeof(p_payload->'weeks') <> 'array'
     or jsonb_array_length(p_payload->'weeks') < 1 then
    return false;
  end if;
  for patch in select value from jsonb_array_elements(p_payload->'weeks')
  loop
    if coalesce(patch->>'weekNumber', '') = ''
       or coalesce(patch->>'theme', '') = ''
       or jsonb_typeof(patch->'intentions') <> 'array'
       or coalesce(patch->>'energyType', '') = ''
       or coalesce(patch->>'cosmicContext', '') = '' then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create or replace function public.stelloquy_insert_proposal(p_user_id uuid, p_kind text, p_payload jsonb)
returns public.stelloquy_action_proposals
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
  row public.stelloquy_action_proposals;
begin
  if p_user_id is null or not exists (select 1 from public.user_profiles where id = p_user_id) then
    raise exception 'Profile not found';
  end if;
  if p_kind not in ('planner', 'year_rework') then
    raise exception 'Unknown proposal kind';
  end if;
  if p_kind = 'planner' and not public.stelloquy_planner_payload_ok(p_payload) then
    raise exception 'That planner proposal is not valid.';
  end if;
  if p_kind = 'year_rework' then
    if not public.stelloquy_rework_payload_ok(p_payload) then
      raise exception 'That week change is incomplete.';
    end if;
    perform pg_advisory_xact_lock(hashtext(p_user_id::text || ':stelloquy-rework'));
    select count(*) into used
      from public.stelloquy_action_proposals
      where user_id = p_user_id
        and kind = 'year_rework'
        and created_at >= date_trunc('month', timezone('utc', now()));
    if used >= 2 then
      raise exception 'This month already has the allowed Blueprint rework proposals.';
    end if;
  end if;
  insert into public.stelloquy_action_proposals(user_id, kind, status, payload)
    values (p_user_id, p_kind, 'pending', coalesce(p_payload, '{}'::jsonb))
    returning * into row;
  return row;
end;
$$;

create or replace function public.stelloquy_decide_proposal(p_user_id uuid, p_id uuid, p_decision text, p_today date)
returns public.stelloquy_action_proposals
language plpgsql
security definer
set search_path = public
as $$
declare
  proposal public.stelloquy_action_proposals;
  change jsonb;
  item public.plan_items;
  applied jsonb := '[]'::jsonb;
  current_bp public.blueprints;
  next_version integer;
  merged jsonb;
  week jsonb;
  patch jsonb;
  inserted public.blueprints;
begin
  if p_user_id is null then
    raise exception 'Profile not found';
  end if;
  if p_decision not in ('approve', 'decline') then
    raise exception 'Unknown decision';
  end if;

  select * into proposal
    from public.stelloquy_action_proposals
    where id = p_id and user_id = p_user_id
    for update;
  if not found then
    raise exception 'That proposal could not be found.';
  end if;
  if proposal.status <> 'pending' then
    return proposal;
  end if;

  if p_decision = 'decline' then
    update public.stelloquy_action_proposals
      set status = 'declined', result = '{"declined":true}'::jsonb, decided_at = now()
      where id = proposal.id
      returning * into proposal;
    return proposal;
  end if;

  if proposal.kind = 'planner' then
    begin
      if exists (
        select 1 from public.context_preferences
        where user_id = p_user_id and include_plans = false
      ) and exists (
        select 1 from jsonb_array_elements(proposal.payload->'changes') as item_change
        where item_change->>'action' in ('move', 'set_aside')
      ) then
        raise exception 'Planner items stay private while plans are not shared with Stelloquy.';
      end if;
    exception
      when undefined_column then null;
      when undefined_table then null;
    end;
    if not public.stelloquy_planner_payload_ok(proposal.payload) then
      raise exception 'That planner proposal is not valid.';
    end if;
    for change in select value from jsonb_array_elements(proposal.payload->'changes')
    loop
      if change->>'action' = 'add' then
        insert into public.plan_items(user_id, title, item_date, start_minute, duration_minutes, source)
          values (
            p_user_id,
            change->>'title',
            (change->>'itemDate')::date,
            nullif(change->>'startMinute', '')::integer,
            coalesce(nullif(change->>'durationMinutes', '')::integer, 30),
            'ai-placed'
          )
          returning * into item;
        applied := applied || jsonb_build_array(jsonb_build_object('action', 'add', 'item', jsonb_build_object('id', item.id, 'title', item.title, 'item_date', item.item_date)));
      elsif change->>'action' = 'move' then
        select * into item from public.plan_items where id = (change->>'itemId')::uuid and user_id = p_user_id;
        if not found then
          raise exception 'That item is not on your planner.';
        end if;
        update public.plan_items
          set item_date = (change->>'itemDate')::date
          where id = item.id and user_id = p_user_id;
        applied := applied || jsonb_build_array(jsonb_build_object('action', 'move', 'itemId', item.id, 'title', item.title, 'itemDate', change->>'itemDate'));
      elsif change->>'action' = 'set_aside' then
        select * into item from public.plan_items where id = (change->>'itemId')::uuid and user_id = p_user_id;
        if not found then
          raise exception 'That item is not on your planner.';
        end if;
        insert into public.stelloquy_set_aside_items(user_id, proposal_id, plan_item_id, snapshot)
          values (p_user_id, proposal.id, item.id, to_jsonb(item));
        delete from public.plan_items where id = item.id and user_id = p_user_id;
        applied := applied || jsonb_build_array(jsonb_build_object('action', 'set_aside', 'itemId', item.id, 'title', item.title, 'itemDate', item.item_date));
      else
        raise exception 'That planner proposal is not valid.';
      end if;
    end loop;
    update public.stelloquy_action_proposals
      set status = 'approved', result = jsonb_build_object('applied', applied), decided_at = now()
      where id = proposal.id
      returning * into proposal;
    return proposal;
  end if;

  select * into current_bp
    from public.blueprints
    where user_id = p_user_id
      and plan_year = (proposal.payload->>'planYear')::integer
      and status = 'ready'
    order by version desc
    limit 1;
  if not found then
    raise exception 'No ready Blueprint is available to rework.';
  end if;

  if not public.stelloquy_rework_payload_ok(proposal.payload) then
    raise exception 'That week change is incomplete.';
  end if;

  merged := '[]'::jsonb;
  for week in select value from jsonb_array_elements(coalesce(current_bp.weeks, '[]'::jsonb))
  loop
    if (week->>'endDate') < p_today::text then
      merged := merged || jsonb_build_array(week);
    else
      patch := null;
      select value into patch
        from jsonb_array_elements(coalesce(proposal.payload->'weeks', '[]'::jsonb))
        where (value->>'weekNumber')::integer = (week->>'weekNumber')::integer
        limit 1;
      if patch is null then
        merged := merged || jsonb_build_array(week);
      else
        if coalesce(patch->>'theme', '') = ''
           or jsonb_typeof(patch->'intentions') <> 'array'
           or coalesce(patch->>'energyType', '') = ''
           or coalesce(patch->>'cosmicContext', '') = '' then
          raise exception 'That week change is incomplete.';
        end if;
        merged := merged || jsonb_build_array(week || jsonb_build_object(
          'theme', patch->>'theme',
          'intentions', patch->'intentions',
          'energyType', patch->>'energyType',
          'cosmicContext', patch->>'cosmicContext'
        ));
      end if;
    end if;
  end loop;

  select coalesce(max(version), 0) + 1 into next_version
    from public.blueprints
    where user_id = p_user_id and plan_year = current_bp.plan_year;

  insert into public.blueprints(
    user_id, plan_year, version, status, year_theme, year_summary, quarters, months, weeks,
    push_periods, rest_periods, push_rest_arc, astrological_context, generated_at, model_used,
    tradition, house_system, generation_prompt
  ) values (
    p_user_id, current_bp.plan_year, next_version, 'ready', current_bp.year_theme, current_bp.year_summary,
    current_bp.quarters, current_bp.months, merged, current_bp.push_periods, current_bp.rest_periods,
    current_bp.push_rest_arc, current_bp.astrological_context, now(), current_bp.model_used,
    current_bp.tradition, current_bp.house_system, current_bp.generation_prompt
  ) returning * into inserted;

  update public.stelloquy_action_proposals
    set status = 'approved',
        result = jsonb_build_object(
          'previousBlueprintId', current_bp.id,
          'previousVersion', current_bp.version,
          'blueprintId', inserted.id,
          'version', inserted.version
        ),
        decided_at = now()
    where id = proposal.id
    returning * into proposal;
  return proposal;
end;
$$;

create or replace function public.stelloquy_restore_set_aside(p_user_id uuid, p_id uuid)
returns public.stelloquy_set_aside_items
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.stelloquy_set_aside_items;
  snap jsonb;
begin
  if p_user_id is null then
    raise exception 'Profile not found';
  end if;
  select * into row
    from public.stelloquy_set_aside_items
    where id = p_id and user_id = p_user_id
    for update;
  if not found then
    raise exception 'That set aside item could not be found.';
  end if;
  if row.restored_at is not null then
    return row;
  end if;
  snap := row.snapshot;
  insert into public.plan_items(
    id, user_id, item_date, title, sort_order, completed_at, created_at, updated_at,
    start_minute, duration_minutes, source, area_goal_id
  ) values (
    (snap->>'id')::uuid,
    p_user_id,
    (snap->>'item_date')::date,
    snap->>'title',
    coalesce((snap->>'sort_order')::smallint, 0),
    nullif(snap->>'completed_at', '')::timestamptz,
    coalesce(nullif(snap->>'created_at', '')::timestamptz, now()),
    now(),
    nullif(snap->>'start_minute', '')::integer,
    coalesce((snap->>'duration_minutes')::integer, 30),
    coalesce(snap->>'source', 'manual'),
    nullif(snap->>'area_goal_id', '')::uuid
  )
  on conflict (id) do nothing;
  update public.stelloquy_set_aside_items
    set restored_at = now()
    where id = row.id
    returning * into row;
  return row;
end;
$$;

create or replace function public.stelloquy_restore_blueprint(p_user_id uuid, p_plan_year integer, p_version integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  source public.blueprints;
  next_version integer;
  inserted public.blueprints;
begin
  if p_user_id is null then
    raise exception 'Profile not found';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_user_id::text || ':stelloquy-blueprint:' || p_plan_year::text));
  select * into source
    from public.blueprints
    where user_id = p_user_id and plan_year = p_plan_year and version = p_version and status = 'ready';
  if not found then
    raise exception 'That Blueprint version could not be found.';
  end if;
  select coalesce(max(version), 0) + 1 into next_version
    from public.blueprints
    where user_id = p_user_id and plan_year = p_plan_year;
  insert into public.blueprints(
    user_id, plan_year, version, status, year_theme, year_summary, quarters, months, weeks,
    push_periods, rest_periods, push_rest_arc, astrological_context, generated_at, model_used,
    tradition, house_system, generation_prompt
  ) values (
    p_user_id, source.plan_year, next_version, 'ready', source.year_theme, source.year_summary,
    source.quarters, source.months, source.weeks, source.push_periods, source.rest_periods,
    source.push_rest_arc, source.astrological_context, now(), source.model_used,
    source.tradition, source.house_system, source.generation_prompt
  ) returning * into inserted;
  return jsonb_build_object('blueprintId', inserted.id, 'version', inserted.version, 'restoredFrom', p_version);
end;
$$;

revoke all on function public.stelloquy_planner_payload_ok(jsonb) from public, anon, authenticated;
revoke all on function public.stelloquy_rework_payload_ok(jsonb) from public, anon, authenticated;
revoke all on function public.stelloquy_insert_proposal(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.stelloquy_decide_proposal(uuid, uuid, text, date) from public, anon, authenticated;
revoke all on function public.stelloquy_restore_set_aside(uuid, uuid) from public, anon, authenticated;
revoke all on function public.stelloquy_restore_blueprint(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.stelloquy_insert_proposal(uuid, text, jsonb) to service_role;
grant execute on function public.stelloquy_decide_proposal(uuid, uuid, text, date) to service_role;
grant execute on function public.stelloquy_restore_set_aside(uuid, uuid) to service_role;
grant execute on function public.stelloquy_restore_blueprint(uuid, integer, integer) to service_role;

notify pgrst, 'reload schema';
commit;
