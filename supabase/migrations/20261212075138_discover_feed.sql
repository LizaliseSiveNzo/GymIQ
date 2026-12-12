create table public.discover_feed_state (
 id boolean primary key default true check(id), story_ids uuid[] not null default '{}',
 updated_at timestamptz, last_attempt timestamptz, lease_token uuid, lease_until timestamptz
);
insert into public.discover_feed_state(id) values(true);
alter table public.discover_feed_state enable row level security;
revoke all on public.discover_feed_state from public,anon,authenticated;
grant select,update on public.discover_feed_state to service_role;

create table public.discover_stories (
 id uuid primary key default gen_random_uuid(), source_url text not null unique,
 source_name text not null, title text not null, summary text not null, evidence_note text not null,
 evidence_type text not null, topic text not null, published_date date, created_at timestamptz not null default now()
);
alter table public.discover_stories enable row level security;
revoke all on public.discover_stories from public,anon,authenticated;
grant select,insert,update on public.discover_stories to service_role;

create function public.claim_discover_refresh(p_token uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare claimed uuid;
begin
 if p_token is null then return false; end if;
 update public.discover_feed_state set lease_token=p_token,lease_until=now()+interval '3 minutes',last_attempt=now()
 where id=true and (updated_at is null or updated_at<now()-interval '24 hours')
 and (last_attempt is null or last_attempt<now()-interval '1 hour')
 and (lease_until is null or lease_until<now()) returning lease_token into claimed;
 return coalesce(claimed=p_token,false);
end $$;
create function public.finish_discover_refresh(p_token uuid,p_ids uuid[]) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_token is null or p_ids is null or cardinality(p_ids) not between 1 and 12 then return false; end if;
 update public.discover_feed_state set story_ids=p_ids,updated_at=now(),lease_token=null,lease_until=null
 where id=true and lease_token=p_token and lease_until>now();
 return found;
end $$;
revoke all on function public.claim_discover_refresh(uuid),public.finish_discover_refresh(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.claim_discover_refresh(uuid),public.finish_discover_refresh(uuid,uuid[]) to service_role;
