-- Anonymous events are deliberately separate from trusted, account-level outcomes.
-- Fixed buckets only. No raw URLs, visitor IDs, health data or contact details.
create table public.acquisition_counts (
  day date not null,
  channel text not null check (channel in ('direct','referral','facebook','instagram','google','meta_ads')),
  step text not null check (step in ('landing','cta','register','submit','failed','google','demo','result','install')),
  total bigint not null default 1,
  primary key (day,channel,step)
);
alter table public.acquisition_counts enable row level security;
revoke all on public.acquisition_counts from public, anon, authenticated;

create function public.count_acquisition(p_step text, p_channel text)
returns void language sql security definer set search_path = '' as $$
  insert into public.acquisition_counts as c (day,channel,step)
    values ((now() at time zone 'Africa/Johannesburg')::date,p_channel,p_step)
  on conflict (day,channel,step) do update set total=c.total+1;
$$;
revoke all on function public.count_acquisition(text,text) from public;
grant execute on function public.count_acquisition(text,text) to anon;

create function public.owner_acquisition(p_period text, p_channel text default 'all')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Africa/Johannesburg')::date;
  first_day date;
  last_day date;
begin
  if not exists(select 1 from public.owner_dashboard_access where user_id=auth.uid() and enabled) then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if p_period not in ('today','yesterday','week','month') or p_period is null then
    raise exception 'Invalid period';
  end if;
  last_day := today - case when p_period='yesterday' then 1 else 0 end;
  first_day := last_day - case p_period when 'week' then 6 when 'month' then 29 else 0 end;
  return (
    with visits as (
      select step, sum(total) as n from public.acquisition_counts
      where day between first_day and last_day and (p_channel='all' or channel=p_channel)
      group by step
    ), cohort as (
      select u.id,a.email_confirmed_at,u.onboarded_at,r.source,
        case when left(r.source,5)='meta_' then 'meta_ads'
          when r.source in ('direct','facebook','instagram','google') then r.source
          when r.source is null then 'unknown' else 'referral' end as channel
      from public.users u join auth.users a on a.id=u.id
      left join public.signup_referrals r on r.user_id=u.id
      where u.created_at >= (first_day::timestamp at time zone 'Africa/Johannesburg')
        and u.created_at < ((last_day+1)::timestamp at time zone 'Africa/Johannesburg')
        and not exists(select 1 from public.owner_reporting_exclusions where user_id=u.id)
        and not exists(select 1 from public.owner_dashboard_access where user_id=u.id)
        and not exists(select 1 from public.workout_logs where client_id=u.id and note like 'GYMIQ_MOCK_%')
    )
    select jsonb_build_object(
      'visits',coalesce((select jsonb_object_agg(step,n) from visits),'{}'::jsonb),
      'campaigns',coalesce((select jsonb_agg(to_jsonb(summary) order by summary.confirmed desc,summary.source)
        from (select source,count(*) as accounts,count(email_confirmed_at) as confirmed,count(onboarded_at) as setup
          from cohort where channel='meta_ads' and p_channel in ('all','meta_ads')
          group by source order by confirmed desc, source limit 50) summary),'[]'::jsonb),
      'accounts',count(*),'confirmed',count(email_confirmed_at),'setup',count(onboarded_at),
      'activated',count(*) filter (where exists (
        select 1 from public.workout_logs where client_id=c.id and completed_at<=now() and cancelled_at is null
      ) or exists (
        select 1 from public.calorie_transactions where user_id=c.id and kind='food'
          and coalesce(meal_snapshot->>'mock_batch','')=''
      )),
      'paid',count(*) filter (where exists (
        select 1 from public.membership_payments where user_id=c.id and mode='live'
          and paid_at<=now() and payment_id is not null
      ))
    ) from cohort c where p_channel='all' or c.channel=p_channel
  );
end $$;
revoke all on function public.owner_acquisition(text,text) from public, anon;
grant execute on function public.owner_acquisition(text,text) to authenticated;

-- Google callbacks cannot carry signup metadata. Confirm consent on first return
-- and only fill an untagged referral on that initial acceptance.
create function public.accept_google_signup(p_version text,p_source text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_version is distinct from '2026-11-v11' or not exists (
    select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null
      and raw_app_meta_data->>'provider'='google'
  ) then
    raise exception 'Sign in with Google again' using errcode='42501';
  end if;
  update public.users set consent_accepted_at=now(),consent_version=p_version
    where id=auth.uid() and consent_accepted_at is null;
  if found and p_source ~ '^[a-z0-9][a-z0-9_-]{0,63}$' then
    update public.signup_referrals set source=p_source where user_id=auth.uid() and source='direct';
  end if;
end $$;
revoke all on function public.accept_google_signup(text,text) from public, anon;
grant execute on function public.accept_google_signup(text,text) to authenticated;
