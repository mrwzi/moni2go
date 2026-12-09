create table public.community_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  handle text not null check (handle ~ '^[A-Za-z0-9_]{3,20}$'),
  time_zone text not null default 'UTC' check (char_length(time_zone) between 1 and 64),
  is_listed boolean not null default false,
  show_online boolean not null default false,
  created_at timestamptz not null default now(),
  constraint community_online_requires_listing
    check (not show_online or is_listed)
);

create unique index community_profiles_handle_lower_idx
  on public.community_profiles (lower(handle));

create table public.community_checkins (
  user_id uuid not null references public.community_profiles (user_id) on delete cascade,
  checkin_day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, checkin_day)
);

create index community_checkins_day_idx
  on public.community_checkins (checkin_day);

create table public.community_presence (
  user_id uuid primary key references public.community_profiles (user_id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

alter table public.community_profiles enable row level security;
alter table public.community_checkins enable row level security;
alter table public.community_presence enable row level security;

revoke all on table public.community_profiles from anon, authenticated;
revoke all on table public.community_checkins from anon, authenticated;
revoke all on table public.community_presence from anon, authenticated;

grant select on table public.community_profiles to authenticated;
grant insert (user_id, handle, time_zone, is_listed, show_online)
  on table public.community_profiles to authenticated;
grant update (handle, time_zone, is_listed, show_online)
  on table public.community_profiles to authenticated;
grant delete on table public.community_profiles to authenticated;
grant select on table public.community_checkins to authenticated;

create policy "Users can read their own community profile"
  on public.community_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own community profile"
  on public.community_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own community profile"
  on public.community_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own community profile"
  on public.community_profiles for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can read their own private community check-ins"
  on public.community_checkins for select to authenticated
  using ((select auth.uid()) = user_id);

create function public.record_community_checkin()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_time_zone text;
  v_checkin_day date;
  v_inserted bigint := 0;
begin
  if v_user_id is null then
    raise exception 'Sign in to record a community check-in.';
  end if;

  select p.time_zone into v_time_zone
  from public.community_profiles as p
  where p.user_id = v_user_id and p.is_listed;

  if not found then
    raise exception 'Join the community before checking in.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as tz
    where tz.name = v_time_zone
  ) then
    v_time_zone := 'UTC';
  end if;

  v_checkin_day := (now() at time zone v_time_zone)::date;

  delete from public.community_checkins as c
  where c.user_id = v_user_id
    and c.checkin_day < v_checkin_day - 6;

  insert into public.community_checkins (user_id, checkin_day)
  values (v_user_id, v_checkin_day)
  on conflict (user_id, checkin_day) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted > 0;
end;
$$;

create function public.touch_community_presence()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Sign in to update community presence.';
  end if;

  if not exists (
    select 1 from public.community_profiles as p
    where p.user_id = v_user_id and p.is_listed and p.show_online
  ) then
    delete from public.community_presence as presence
    where presence.user_id = v_user_id;
    return;
  end if;

  insert into public.community_presence as current_presence (user_id, last_seen_at)
  values (v_user_id, now())
  on conflict (user_id) do update
    set last_seen_at = now()
    where current_presence.last_seen_at < now() - interval '20 seconds';
end;
$$;

create function public.get_community_leaderboard()
returns table (
  handle text,
  checkin_days integer,
  is_online boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.handle,
    count(distinct c.checkin_day)::integer as checkin_days,
    coalesce(
      p.show_online and bool_or(
        presence.last_seen_at >= now() - interval '90 seconds'
      ),
      false
    ) as is_online
  from public.community_profiles as p
  left join public.community_checkins as c
    on c.user_id = p.user_id
    and c.checkin_day >= (pg_catalog.timezone(case
      when exists (
        select 1 from pg_catalog.pg_timezone_names as tz
        where tz.name = p.time_zone
      ) then p.time_zone
      else 'UTC'
    end, now())::date - 6)
    and c.checkin_day <= pg_catalog.timezone(case
      when exists (
        select 1 from pg_catalog.pg_timezone_names as tz
        where tz.name = p.time_zone
      ) then p.time_zone
      else 'UTC'
    end, now())::date
  left join public.community_presence as presence
    on presence.user_id = p.user_id
  where p.is_listed
  group by p.user_id, p.handle, p.show_online, presence.last_seen_at
  order by count(distinct c.checkin_day) desc, lower(p.handle)
  limit 100;
$$;

revoke all on function public.record_community_checkin() from public, anon;
revoke all on function public.touch_community_presence() from public, anon;
revoke all on function public.get_community_leaderboard() from public, anon;
grant execute on function public.record_community_checkin() to authenticated;
grant execute on function public.touch_community_presence() to authenticated;
grant execute on function public.get_community_leaderboard() to authenticated;
