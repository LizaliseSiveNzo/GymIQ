-- Live usage is reserved in one-minute blocks so a disconnected or modified
-- client cannot reclaim a token that is still usable with Google's API.
create table public.live_coach_leases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month_start date not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  seconds_reserved integer not null check (seconds_reserved between 1 and 60),
  issued boolean not null default false
);
create index live_coach_leases_user_month on public.live_coach_leases (user_id, month_start);
alter table public.live_coach_leases enable row level security;
revoke all on public.live_coach_leases from public, anon, authenticated;
grant select, insert, update, delete on public.live_coach_leases to service_role;

create table public.live_coach_usage (
  event_id uuid primary key,
  lease_id uuid not null references public.live_coach_leases(id) on delete cascade,
  created_at timestamptz not null default now(),
  input_text integer not null default 0 check (input_text between 0 and 10000000),
  input_audio integer not null default 0 check (input_audio between 0 and 10000000),
  input_video integer not null default 0 check (input_video between 0 and 10000000),
  output_text integer not null default 0 check (output_text between 0 and 10000000),
  output_audio integer not null default 0 check (output_audio between 0 and 10000000),
  incomplete boolean not null default false
);
create index live_coach_usage_lease on public.live_coach_usage (lease_id);
alter table public.live_coach_usage enable row level security;
revoke all on public.live_coach_usage from public, anon, authenticated;
grant select, insert on public.live_coach_usage to service_role;

create function public.reserve_live_coach_minute(p_user uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_month date := date_trunc('month', v_now at time zone 'Africa/Johannesburg')::date;
  v_reset timestamptz := ((v_month + interval '1 month')::timestamp at time zone 'Africa/Johannesburg');
  v_used integer;
  v_seconds integer;
  v_id uuid;
  v_expires timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('gymiq-live:' || p_user::text, 0));
  v_now := clock_timestamp();
  v_month := date_trunc('month', v_now at time zone 'Africa/Johannesburg')::date;
  v_reset := ((v_month + interval '1 month')::timestamp at time zone 'Africa/Johannesburg');
  select coalesce(sum(seconds_reserved), 0)::integer into v_used
    from public.live_coach_leases where user_id = p_user and month_start = v_month;
  v_seconds := least(60, 1200 - v_used, greatest(0, floor(extract(epoch from (v_reset-v_now)))::integer));
  if v_seconds < 10 then
    return jsonb_build_object('remaining_seconds', greatest(0,1200-v_used), 'reset_at',v_reset);
  end if;
  v_expires := v_now + make_interval(secs => v_seconds);
  insert into public.live_coach_leases(user_id, month_start, expires_at, seconds_reserved)
    values(p_user,v_month,v_expires,v_seconds) returning id into v_id;
  return jsonb_build_object('lease_id',v_id,'expires_at',v_expires,'remaining_seconds',1200-v_used,'reset_at',v_reset);
end $$;
revoke all on function public.reserve_live_coach_minute(uuid) from public, anon, authenticated;
grant execute on function public.reserve_live_coach_minute(uuid) to service_role;

create function public.owner_live_coach_cost_report(p_actor uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_result jsonb;
begin
  if not exists (select 1 from public.owner_dashboard_access where user_id=p_actor and enabled) then
    raise exception 'Owner access required';
  end if;
  with leases as (
    select * from public.live_coach_leases
    where month_start=date_trunc('month',now() at time zone 'Africa/Johannesburg')::date
  ), turns as (
    select u.* from public.live_coach_usage u join leases l on l.id=u.lease_id
  )
  select jsonb_build_object(
    'month_start',date_trunc('month',now() at time zone 'Africa/Johannesburg')::date,
    'reserved_seconds',(select coalesce(sum(seconds_reserved),0) from leases),
    'users',(select count(distinct user_id) from leases),
    'leases',(select count(*) from leases),
    'leases_with_turns',(select count(distinct lease_id) from turns),
    'reported_turns',(select count(*) from turns),
    'incomplete_turns',(select count(*) from turns where incomplete),
    'estimated_usd',(select coalesce(sum((input_text*0.75 + input_audio*3.0 + input_video*1.0 + output_text*4.5 + output_audio*12.0)/1000000.0),0) from turns)
  ) into v_result;
  return v_result;
end $$;
revoke all on function public.owner_live_coach_cost_report(uuid) from public, anon, authenticated;
grant execute on function public.owner_live_coach_cost_report(uuid) to service_role;

