-- Store only the free feature and Johannesburg day. No event payload or timestamps.
create schema gymiq_research;
revoke all on schema gymiq_research from public, anon, authenticated;
grant usage on schema gymiq_research to authenticated;

create table gymiq_research.choices (
  user_id uuid primary key references auth.users(id) on delete cascade,
  opted_in boolean not null,
  decided_on date not null
);
create table gymiq_research.feature_days (
  user_id uuid not null references gymiq_research.choices(user_id) on delete cascade,
  day date not null,
  feature text not null,
  primary key(user_id,day,feature)
);
create index feature_days_date on gymiq_research.feature_days(day);
alter table gymiq_research.choices enable row level security;
alter table gymiq_research.feature_days enable row level security;
revoke all on all tables in schema gymiq_research from public, anon, authenticated;
create policy internal_choices on gymiq_research.choices for all to postgres using (true) with check (true);
create policy internal_days on gymiq_research.feature_days for all to postgres using (true) with check (true);

create function gymiq_research.preference(p_user uuid, p_enabled boolean)
returns text language plpgsql security definer set search_path='' as $$
declare enabled boolean;
begin
  if auth.uid() is null or p_user is distinct from auth.uid() then
    raise exception 'Sign in required' using errcode='42501';
  end if;
  if p_enabled is not null then
    insert into gymiq_research.choices values(p_user,p_enabled,(now() at time zone 'Africa/Johannesburg')::date)
    on conflict(user_id) do update set opted_in=excluded.opted_in, decided_on=excluded.decided_on;
    if not p_enabled then delete from gymiq_research.feature_days where user_id=p_user; end if;
  end if;
  select opted_in into enabled from gymiq_research.choices where user_id=p_user;
  return case when enabled then 'on' when not enabled then 'off' else 'unset' end;
end $$;

create function gymiq_research.note_day(p_user uuid,p_feature text)
returns boolean language plpgsql security definer set search_path='' as $$
declare today date := (now() at time zone 'Africa/Johannesburg')::date;
begin
  if auth.uid() is null or p_user is distinct from auth.uid() then return false; end if;
  if p_feature is null or p_feature not in (
    'food','sets','programme','schedule','meal_plan','quick','readiness','weight','run','timer','rest','run_card','review','checkin','view_records','view_history','view_patterns','view_report','view_reviews','view_analytics','view_partners','view_achievements','view_library','view_insights','view_health','view_food_insights','view_diary','view_meal_plan','view_adaptive','finish','view_drills') then return false; end if;
  -- Serialise with withdrawal, including when another device still has an old choice.
  perform 1 from gymiq_research.choices where user_id=p_user and opted_in for share;
  if not found or public.has_active_membership()
    or exists(select from public.owner_dashboard_access where user_id=p_user)
    or exists(select from public.owner_reporting_exclusions where user_id=p_user)
    or exists(select from public.workout_logs where client_id=p_user and note like 'GYMIQ_MOCK_%')
    then return false; end if;
  delete from gymiq_research.feature_days where day < today-28;
  insert into gymiq_research.feature_days values(p_user,today,p_feature) on conflict do nothing;
  return true;
end $$;

create function gymiq_research.report() returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date := (now() at time zone 'Africa/Johannesburg')::date; result jsonb;
begin
  if auth.uid() is null or not public.owner_has_app_access() then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  delete from gymiq_research.feature_days where day < today-28;
  with participants as materialized (
    select c.user_id from gymiq_research.choices c where c.opted_in
      and not exists(select from public.owner_dashboard_access where user_id=c.user_id)
      and not exists(select from public.owner_reporting_exclusions where user_id=c.user_id)
      and not exists(select from public.workout_logs where client_id=c.user_id and note like 'GYMIQ_MOCK_%')
  ), usage as materialized (
    select user_id,day,feature from gymiq_research.feature_days join participants using(user_id)
    where day between today-28 and today-1
  ), per_user as (
    select user_id,feature,count(*) as days,count(*) filter(where day>=today-7) as last7,
      count(distinct ((today-1-day)/7)) as weeks
    from usage group by user_id,feature
  ), totals as (
    select feature,count(*) as users,sum(days) as user_days,
      count(*) filter(where weeks>=3) as regular,
      count(*) filter(where last7>=5) as frequent,
      count(*) filter(where last7=7) as daily
    from per_user group by feature having count(*)>=5
  )
  select jsonb_build_object(
    'from',today-28,'through',today-1,'participants',(select count(*) from participants),
    'active',(select count(distinct user_id) from usage),
    'features',coalesce((select jsonb_agg(to_jsonb(t)) from totals t),'[]'::jsonb)
  ) into result;
  return result;
end $$;

create function public.research_choice(p_user uuid,p_enabled boolean default null)
returns text language sql security invoker set search_path='' as $$
  select gymiq_research.preference(p_user,p_enabled)
$$;
create function public.record_free_feature(p_user uuid,p_feature text)
returns boolean language sql security invoker set search_path='' as $$
  select gymiq_research.note_day(p_user,p_feature)
$$;
create function public.owner_feature_report()
returns jsonb language sql security invoker set search_path='' as $$
  select gymiq_research.report()
$$;
revoke all on all functions in schema gymiq_research from public,anon,authenticated;
grant execute on all functions in schema gymiq_research to authenticated;
revoke all on function public.research_choice(uuid,boolean),public.record_free_feature(uuid,text),public.owner_feature_report() from public,anon,authenticated;
grant execute on function public.research_choice(uuid,boolean),public.record_free_feature(uuid,text),public.owner_feature_report() to authenticated;
