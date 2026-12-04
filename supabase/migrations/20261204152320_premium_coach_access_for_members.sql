-- A code grant is a Premium entitlement just like an active paid or trial
-- membership. Use the caller's identity only; code records remain private.
create or replace function public.has_active_membership()
returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    public.owner_has_app_access()
    or exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid() and m.expires_at > now()
    )
    or exists (
      select 1 from public.premium_access_grants g
      join public.premium_access_codes c on c.id = g.code_id
      where g.user_id = auth.uid() and g.expires_at > now() and c.revoked_at is null
    )
  );
$$;
revoke all on function public.has_active_membership() from public, anon, authenticated;
grant execute on function public.has_active_membership() to authenticated, service_role;

-- Access remains subject to the independent Premium checks and Live quota.
-- Provision this flag at account creation so it is not an owner-only allowlist.
create function public.provision_personal_coach_access()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.personal_coach_access(user_id, enabled)
  values (new.id, true)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function public.provision_personal_coach_access() from public, anon, authenticated, service_role;

create trigger provision_personal_coach_access_after_signup
after insert on public.users
for each row execute function public.provision_personal_coach_access();

-- Include earlier accounts, including ones that were previously disabled.
insert into public.personal_coach_access(user_id, enabled)
select u.id, true from public.users u
on conflict (user_id) do update set enabled = true
where public.personal_coach_access.enabled is distinct from true;
