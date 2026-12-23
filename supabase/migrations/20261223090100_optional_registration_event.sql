-- Server-only delivery receipts. No ad identifiers or health data.
create table public.registration_events (
  user_id uuid references public.users(id) on delete cascade,
  test boolean not null,
  event_id uuid not null unique default gen_random_uuid(),
  consent_version text not null default 'ad-measurement-v1',
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key(user_id,test)
);
alter table public.registration_events enable row level security;
revoke all on public.registration_events from public,anon,authenticated;
grant select,update on public.registration_events to service_role;

create function public.claim_registration_event(p_user uuid,p_test boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  claimed uuid;
begin
  insert into public.registration_events as r (user_id,test) values(p_user,p_test)
    on conflict (user_id,test) do update set claimed_at=now()
      where r.sent_at is null and r.claimed_at < now()-interval '1 minute'
    returning event_id into claimed;
  if claimed is not null then
    return jsonb_build_object('send',true,'event_id',claimed);
  end if;
  if exists(select 1 from public.registration_events where user_id=p_user and test=p_test and sent_at is not null) then
    return jsonb_build_object('send',false);
  end if;
  return null;
end $$;
revoke all on function public.claim_registration_event(uuid,boolean) from public, anon, authenticated;
grant execute on function public.claim_registration_event(uuid,boolean) to service_role;
