-- Explicit, server-managed exceptions; a customer cannot grant themselves access.
create table public.live_coach_unlimited_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.live_coach_unlimited_access enable row level security;
revoke all on public.live_coach_unlimited_access from public, anon, authenticated;
grant select, insert, delete on public.live_coach_unlimited_access to service_role;

-- Seed only the verified account the owner designated for testing.
insert into public.live_coach_unlimited_access(user_id)
select id from auth.users where lower(email)='lizalisenzo@gmail.com' and email_confirmed_at is not null;

create or replace function public.reserve_live_coach_minute(p_user uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_month date;
  v_reset timestamptz;
  v_used integer := 0;
  v_seconds integer;
  v_id uuid;
  v_expires timestamptz;
  v_unlimited boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('gymiq-live:' || p_user::text, 0));
  v_now := clock_timestamp();
  v_month := date_trunc('month', v_now at time zone 'Africa/Johannesburg')::date;
  v_reset := ((v_month + interval '1 month')::timestamp at time zone 'Africa/Johannesburg');
  select exists(select 1 from public.live_coach_unlimited_access where user_id=p_user) into v_unlimited;
  if v_unlimited then
    v_seconds := 60;
  else
    select coalesce(sum(seconds_reserved), 0)::integer into v_used
      from public.live_coach_leases where user_id=p_user and month_start=v_month;
    v_seconds := least(60, 1200-v_used, greatest(0, floor(extract(epoch from (v_reset-v_now)))::integer));
  end if;
  if v_seconds < 10 then
    return jsonb_build_object('remaining_seconds', greatest(0,1200-v_used), 'reset_at',v_reset, 'unlimited',false);
  end if;
  v_expires := v_now + make_interval(secs => v_seconds);
  insert into public.live_coach_leases(user_id,month_start,expires_at,seconds_reserved)
    values(p_user,v_month,v_expires,v_seconds) returning id into v_id;
  -- Large finite value keeps existing installed app versions renewing correctly.
  return jsonb_build_object('lease_id',v_id,'expires_at',v_expires,
    'remaining_seconds',case when v_unlimited then 2147483647 else 1200-v_used end,
    'reset_at',v_reset,'unlimited',v_unlimited);
end $$;
revoke all on function public.reserve_live_coach_minute(uuid) from public, anon, authenticated;
grant execute on function public.reserve_live_coach_minute(uuid) to service_role;
