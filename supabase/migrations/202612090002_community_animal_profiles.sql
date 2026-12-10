alter table public.community_profiles
  add column avatar_animal text not null default 'fox';

alter table public.community_profiles
  add constraint community_profiles_avatar_animal_check
  check (avatar_animal in (
    'fox', 'cat', 'dog', 'owl', 'bear', 'rabbit', 'turtle', 'penguin'
  ));

alter table public.community_profiles
  alter column show_online set default true;

update public.community_profiles
set show_online = true
where is_listed;

revoke update (handle)
  on table public.community_profiles from authenticated;
grant insert (user_id, handle, avatar_animal, time_zone, is_listed, show_online)
  on table public.community_profiles to authenticated;
grant update (avatar_animal, time_zone, is_listed, show_online)
  on table public.community_profiles to authenticated;

drop function public.get_community_leaderboard();

create function public.get_community_leaderboard()
returns table (
  handle text,
  avatar_animal text,
  checkin_days integer,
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
    count(distinct c.checkin_day)::integer as checkin_days,
    p.show_online as presence_shared,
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
  group by p.user_id, p.handle, p.avatar_animal, p.show_online, presence.last_seen_at
  order by count(distinct c.checkin_day) desc, lower(p.handle)
  limit 100;
$$;

revoke all on function public.get_community_leaderboard() from public, anon;
grant execute on function public.get_community_leaderboard() to authenticated;
