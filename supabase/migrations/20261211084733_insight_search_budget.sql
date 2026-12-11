-- Service-only counters protect the paid search API even under concurrent requests.
create table public.insight_search_requests (user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create index insight_search_requests_user_date on public.insight_search_requests(user_id, created_at);
create index insight_search_requests_date on public.insight_search_requests(created_at);
alter table public.insight_search_requests enable row level security;
revoke all on public.insight_search_requests from public, anon, authenticated;
grant select, insert on public.insight_search_requests to service_role;

create table public.insight_video_cache (exercise_id uuid primary key references public.exercises(id) on delete cascade, videos jsonb not null, updated_at timestamptz not null default now());
alter table public.insight_video_cache enable row level security;
revoke all on public.insight_video_cache from public, anon, authenticated;
grant select, insert, update on public.insight_video_cache to service_role;

create function public.reserve_insight_search(p_user uuid) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_user is null then return false; end if;
  perform pg_advisory_xact_lock(hashtext('gymiq-insight-search'));
  if (select count(*) from public.insight_search_requests where user_id=p_user and created_at > now()-interval '1 minute') >= 5
    or (select count(*) from public.insight_search_requests where user_id=p_user and created_at > now()-interval '1 day') >= 30
    or (select count(*) from public.insight_search_requests where created_at > now()-interval '1 day') >= 500 then return false; end if;
  insert into public.insight_search_requests(user_id) values(p_user);
  return true;
end $$;
revoke all on function public.reserve_insight_search(uuid) from public, anon, authenticated;
grant execute on function public.reserve_insight_search(uuid) to service_role;
