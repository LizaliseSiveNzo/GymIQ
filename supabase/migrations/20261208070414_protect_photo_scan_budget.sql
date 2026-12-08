-- Reservation happens before a provider call, even if it times out or fails.
-- Global rows are anonymous so deleting an account cannot reset the allowance.
create table public.photo_scan_provider_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  outcome text not null default 'reserved' check (outcome in ('reserved','success','unrecognised','provider_error')),
  input_tokens integer check (input_tokens is null or input_tokens between 0 and 10000000),
  output_tokens integer check (output_tokens is null or output_tokens between 0 and 10000000),
  thinking_tokens integer check (thinking_tokens is null or thinking_tokens between 0 and 10000000),
  total_tokens integer check (total_tokens is null or total_tokens between 0 and 10000000)
);
create index photo_scan_provider_requests_created_at on public.photo_scan_provider_requests(created_at);
alter table public.photo_scan_provider_requests enable row level security;
revoke all on public.photo_scan_provider_requests from public, anon, authenticated;
grant select, insert, update on public.photo_scan_provider_requests to service_role;

drop policy if exists photo_scan_log_own on public.photo_scan_log;
revoke all on public.photo_scan_log from public, anon, authenticated;
grant select, insert on public.photo_scan_log to service_role;

create function public.reserve_photo_scan(p_user uuid, p_premium boolean) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare request_id uuid; day_start timestamptz := date_trunc('day',now() at time zone 'Africa/Johannesburg') at time zone 'Africa/Johannesburg';
  month_start timestamptz := date_trunc('month',now() at time zone 'Africa/Johannesburg') at time zone 'Africa/Johannesburg';
begin
 if p_user is null or p_premium is null then raise exception 'Invalid scan request'; end if;
 -- One transaction lock makes the user, minute, daily and monthly checks atomic.
 perform pg_advisory_xact_lock(hashtextextended('gymiq:photo-scan:budget',0));
 if (select count(*) from public.photo_scan_log where user_id=p_user and created_at>now()-interval '1 minute') >= 10 then
  return jsonb_build_object('status','rate_limit');
 end if;
 if not p_premium and (select count(*) from public.photo_scan_log where user_id=p_user and created_at>=day_start) >= 3 then
  return jsonb_build_object('status','user_limit');
 end if;
 -- Interim service-wide safeguards, not a provider billing cap. Tune as usage grows.
 if (select count(*) from public.photo_scan_provider_requests where created_at>=day_start) >= 500
    or (select count(*) from public.photo_scan_provider_requests where created_at>=month_start) >= 10000 then
  return jsonb_build_object('status','app_limit');
 end if;
 insert into public.photo_scan_provider_requests default values returning id into request_id;
 insert into public.photo_scan_log(user_id) values (p_user);
 return jsonb_build_object('status','reserved','id',request_id);
end $$;
revoke all on function public.reserve_photo_scan(uuid,boolean) from public, anon, authenticated;
grant execute on function public.reserve_photo_scan(uuid,boolean) to service_role;

create function public.owner_photo_scan_report(p_actor uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or not exists(select 1 from public.owner_dashboard_access where user_id=p_actor and enabled) then
  raise exception 'Owner access required' using errcode='42501';
 end if;
 return (select jsonb_build_object(
  'attempts',count(*), 'successes',count(*) filter(where outcome='success'),
  'unrecognised',count(*) filter(where outcome='unrecognised'),
  'provider_errors',count(*) filter(where outcome='provider_error'),
  'unfinished',count(*) filter(where outcome='reserved'),
  'missing_usage',count(*) filter(where total_tokens is null),
  'input_tokens',coalesce(sum(input_tokens),0), 'output_tokens',coalesce(sum(output_tokens),0),
  'thinking_tokens',coalesce(sum(thinking_tokens),0), 'total_tokens',coalesce(sum(total_tokens),0)
 ) from public.photo_scan_provider_requests
 where created_at >= date_trunc('month',now() at time zone 'Africa/Johannesburg') at time zone 'Africa/Johannesburg');
end $$;
revoke all on function public.owner_photo_scan_report(uuid) from public, anon, authenticated;
grant execute on function public.owner_photo_scan_report(uuid) to service_role;
