create table public.community_habit_days (
  user_id uuid not null references public.community_profiles (user_id) on delete cascade,
  habit_type text not null check (
    habit_type in ('app_active', 'plan_review', 'money_recorded')
  ),
  activity_day date not null,
  primary key (user_id, habit_type, activity_day)
);

create index community_habit_days_activity_idx
  on public.community_habit_days (user_id, activity_day);

alter table public.community_habit_days enable row level security;
revoke all on table public.community_habit_days from anon, authenticated;
grant select on table public.community_habit_days to authenticated;

create policy "Users can read their own private community habits"
  on public.community_habit_days for select to authenticated
  using ((select auth.uid()) = user_id);

create function public.record_community_habit(p_habit_type text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_time_zone text;
  v_activity_day date;
begin
  if v_user_id is null then
    raise exception 'Sign in to record a community habit.';
  end if;

  if p_habit_type not in ('plan_review', 'money_recorded') then
    raise exception 'Unsupported community habit.';
  end if;

  select p.time_zone into v_time_zone
  from public.community_profiles as p
  where p.user_id = v_user_id and p.is_listed;

  if not found then
    return;
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as tz
    where tz.name = v_time_zone
  ) then
    v_time_zone := 'UTC';
  end if;

  v_activity_day := pg_catalog.timezone(v_time_zone, now())::date;

  insert into public.community_habit_days (user_id, habit_type, activity_day)
  values (v_user_id, p_habit_type, v_activity_day)
  on conflict do nothing;
end;
$$;

create or replace function public.touch_community_presence()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_time_zone text;
begin
  if v_user_id is null then
    raise exception 'Sign in to update community presence.';
  end if;

  if not exists (
    select 1 from public.community_profiles as p
    where p.user_id = v_user_id and p.is_listed
  ) then
    delete from public.community_presence as presence
    where presence.user_id = v_user_id;
    delete from public.community_habit_days as habit
    where habit.user_id = v_user_id;
    return;
  end if;

  select p.time_zone into v_time_zone
  from public.community_profiles as p
  where p.user_id = v_user_id;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names as tz
    where tz.name = v_time_zone
  ) then
    v_time_zone := 'UTC';
  end if;

  insert into public.community_habit_days (user_id, habit_type, activity_day)
  values (
    v_user_id,
    'app_active',
    pg_catalog.timezone(v_time_zone, now())::date
  )
  on conflict do nothing;

  if exists (
    select 1 from public.community_profiles as p
    where p.user_id = v_user_id and p.show_online
  ) then
    insert into public.community_presence as current_presence (user_id, last_seen_at)
    values (v_user_id, now())
    on conflict (user_id) do update
      set last_seen_at = now()
      where current_presence.last_seen_at < now() - interval '20 seconds';
  else
    delete from public.community_presence as presence
    where presence.user_id = v_user_id;
  end if;
end;
$$;

drop function public.get_community_leaderboard();

create function public.get_community_leaderboard()
returns table (
  handle text,
  avatar_animal text,
  engaged_days integer,
  active_days integer,
  plan_days integer,
  recorded_days integer,
  presence_shared boolean,
  is_online boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.handle,
    p.avatar_animal,
    habits.engaged_days,
    habits.active_days,
    habits.plan_days,
    habits.recorded_days,
    p.show_online as presence_shared,
    coalesce(
      p.show_online and presence.last_seen_at >= now() - interval '90 seconds',
      false
    ) as is_online
  from public.community_profiles as p
  left join public.community_presence as presence
    on presence.user_id = p.user_id
  cross join lateral (
    select
      (count(distinct h.activity_day))::integer as engaged_days,
      (count(distinct h.activity_day) filter (
        where h.habit_type = 'app_active'
      ))::integer as active_days,
      (count(distinct h.activity_day) filter (
        where h.habit_type = 'plan_review'
      ))::integer as plan_days,
      (count(distinct h.activity_day) filter (
        where h.habit_type = 'money_recorded'
      ))::integer as recorded_days
    from public.community_habit_days as h
    where h.user_id = p.user_id
      and h.activity_day >= (pg_catalog.timezone(case
        when exists (
          select 1 from pg_catalog.pg_timezone_names as tz
          where tz.name = p.time_zone
        ) then p.time_zone
        else 'UTC'
      end, now())::date - 6)
      and h.activity_day <= pg_catalog.timezone(case
        when exists (
          select 1 from pg_catalog.pg_timezone_names as tz
          where tz.name = p.time_zone
        ) then p.time_zone
        else 'UTC'
      end, now())::date
  ) as habits
  where p.is_listed
  order by habits.engaged_days desc, habits.plan_days desc,
    habits.recorded_days desc, lower(p.handle)
  limit 100;
$$;

revoke all on function public.record_community_habit(text) from public, anon;
grant execute on function public.record_community_habit(text) to authenticated;
revoke all on function public.touch_community_presence() from public, anon;
grant execute on function public.touch_community_presence() to authenticated;
revoke all on function public.get_community_leaderboard() from public, anon;
grant execute on function public.get_community_leaderboard() to authenticated;
