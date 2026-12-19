begin;
create table public.forecast_channels (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.user_profiles(id) on delete cascade,
 name text not null check (length(name) between 1 and 100),
 channel text not null check (length(channel) between 2 and 100),
 created_at timestamptz not null default now(),
 unique(user_id,channel)
);

-- Snapshot attribution so unfollowing never destroys bookmarks.
create table public.forecasts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.user_profiles(id) on delete cascade,
 astrologer text not null check (length(astrologer) between 1 and 100),
 channel text,
 title text not null check (length(title) between 1 and 180),
 video text not null check (video ~ '^[A-Za-z0-9_-]{11}$'),
 seconds integer not null default 0 check (seconds between 0 and 604800),
 cadence text not null check (cadence in ('Week','Month','Year')),
 starts date not null,
 ends date not null check (ends >= starts),
 revisit date,
 watched boolean not null default false,
 note text not null default '' check (length(note)<=4000),
 reflection text not null default '' check (length(reflection)<=4000),
 created_at timestamptz not null default now(),
 unique(user_id,video,seconds,starts,cadence),
 unique(user_id,id)
);
create index forecast_dates on public.forecasts(user_id,starts,ends);
create table public.forecast_links (
 id uuid not null unique default gen_random_uuid(),
 user_id uuid not null,
 forecast_id uuid not null,
 kind text not null check(kind in ('pattern','topic')),
 target text not null check(length(target) between 1 and 250),
 primary key(user_id,forecast_id,kind,target),
 foreign key(user_id,forecast_id) references public.forecasts(user_id,id) on delete cascade
);
alter table public.forecast_channels enable row level security;
alter table public.forecasts enable row level security;
alter table public.forecast_links enable row level security;
create policy own_channels on public.forecast_channels for all to authenticated
 using (user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id()));
create policy own_forecasts on public.forecasts for all to authenticated
 using (user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id()));
create policy own_links on public.forecast_links for all to authenticated
 using (user_id in (select id from public.user_profiles where clerk_user_id=app_current_clerk_user_id()));
grant select,insert,update,delete on public.forecast_channels,public.forecasts,public.forecast_links to authenticated;
commit;
