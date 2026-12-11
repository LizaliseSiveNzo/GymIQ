create table public.insight_search_leases (
 search_key text primary key check (length(search_key) between 1 and 150),
 owner_token uuid not null,
 expires_at timestamptz not null
);
alter table public.insight_search_leases enable row level security;
revoke all on public.insight_search_leases from public, anon, authenticated;
grant select,insert,update,delete on public.insight_search_leases to service_role;

create function public.claim_insight_search(p_key text,p_token uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare claimed uuid;
begin
 if p_key is null or length(p_key) not between 1 and 150 or p_token is null then raise exception 'Invalid lease'; end if;
 insert into public.insight_search_leases(search_key,owner_token,expires_at)
 values(p_key,p_token,now()+interval '90 seconds')
 on conflict(search_key) do update set owner_token=excluded.owner_token,expires_at=excluded.expires_at
 where public.insight_search_leases.expires_at < now()
 returning owner_token into claimed;
 return claimed=p_token;
end $$;
create function public.release_insight_search(p_key text,p_token uuid) returns void
language sql security invoker set search_path='' as $$
 delete from public.insight_search_leases where search_key=p_key and owner_token=p_token;
$$;
revoke all on function public.claim_insight_search(text,uuid),public.release_insight_search(text,uuid) from public,anon,authenticated;
grant execute on function public.claim_insight_search(text,uuid),public.release_insight_search(text,uuid) to service_role;
