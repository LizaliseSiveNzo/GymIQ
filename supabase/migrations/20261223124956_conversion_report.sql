-- Tab-day totals stay anonymous. No join key to the account milestones.
alter table public.acquisition_counts drop constraint acquisition_counts_step_check,
  add constraint acquisition_counts_step_check check (
    step in ('landing','cta','register','submit','failed','google','demo','result','install')
    or step ~ '^(free|premium|compare|home)_(landing|demo|cta|register|attempt)$'
  );

-- Store only the first occurrence of each fixed event per account.
create table public.conversion_milestones (
  user_id uuid not null references public.users(id) on delete cascade,
  step text not null check (step in ('view','pay','error','cancelled','failed')),
  seen_at timestamptz not null default now(),
  primary key(user_id,step)
);
alter table public.conversion_milestones enable row level security;
revoke all on public.conversion_milestones from public, anon, authenticated;
grant insert(user_id,step) on public.conversion_milestones to authenticated;
create policy record_own_milestone on public.conversion_milestones
  for insert to authenticated with check (user_id=(select auth.uid()));

create or replace function public.owner_acquisition(p_period text, p_channel text default 'all')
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
    ), eligible as (
      select u.id,u.created_at,a.email_confirmed_at,u.onboarded_at,r.source,
        case when left(r.source,5)='meta_' then 'meta_ads'
          when r.source in ('direct','facebook','instagram','google') then r.source
          when r.source is null then 'unknown' else 'referral' end as channel
      from public.users u join auth.users a on a.id=u.id
      left join public.signup_referrals r on r.user_id=u.id
      where u.created_at is not null
        and u.created_at < ((last_day+1)::timestamp at time zone 'Africa/Johannesburg')
        and not exists(select 1 from public.owner_reporting_exclusions where user_id=u.id)
        and not exists(select 1 from public.owner_dashboard_access where user_id=u.id)
        and not exists(select 1 from public.workout_logs where client_id=u.id and note like 'GYMIQ_MOCK_%')
    ), audience as (
      select * from eligible where p_channel='all' or channel=p_channel
    ), payments as (
      select p.user_id,p.created_at,case when p.payment_id is not null then p.paid_at end as paid_at,
        row_number() over(partition by p.user_id order by case when p.payment_id is not null then p.paid_at end nulls last,p.checkout_id) as sequence
      from public.membership_payments p join audience a on a.id=p.user_id
      where p.mode='live'
    ), verified as (
      select * from payments where paid_at<=now()
    ), cohort as (
      select a.*, m.steps,
        exists(select 1 from payments where user_id=a.id) as checkout,
        exists(select 1 from verified where user_id=a.id) as paying,
        exists(select 1 from verified where user_id=a.id and sequence>1) as renewed,
        exists(select 1 from public.workout_logs where client_id=a.id and completed_at<=now() and cancelled_at is null)
        or exists(select 1 from public.calorie_transactions where user_id=a.id and kind='food'
          and coalesce(meal_snapshot->>'mock_batch','')='') as activated
      from audience a
      cross join lateral (
        select coalesce(array_agg(step),'{}') as steps from public.conversion_milestones where user_id=a.id
      ) m
      where a.created_at >= (first_day::timestamp at time zone 'Africa/Johannesburg')
    )
    select jsonb_build_object(
      'visits',coalesce((select jsonb_object_agg(step,n) from visits),'{}'::jsonb),
      'campaigns',coalesce((select jsonb_agg(to_jsonb(summary) order by summary.confirmed desc,summary.source)
        from (select source,count(*) as accounts,count(email_confirmed_at) as confirmed,count(onboarded_at) as setup,
          count(*) filter(where activated) as activated,count(*) filter(where checkout) as checkout,
          count(*) filter(where paying) as paid,count(*) filter(where renewed) as renewed
          from cohort where channel='meta_ads'
          group by source order by confirmed desc, source limit 50) summary),'[]'::jsonb),
      'accounts',count(*),'confirmed',count(email_confirmed_at),'setup',count(onboarded_at),
      'activated',count(*) filter(where activated),
      'viewed',count(*) filter(where 'view'=any(steps)),
      'tapped',count(*) filter(where 'pay'=any(steps)),
      'errors',count(*) filter(where 'error'=any(steps)),
      'cancelled',count(*) filter(where 'cancelled'=any(steps)),
      'failed',count(*) filter(where 'failed'=any(steps)),
      'checkout',count(*) filter(where checkout),
      'paid',count(*) filter(where paying),'renewed',count(*) filter(where renewed),
      'unconfirmed',count(*) filter(where email_confirmed_at is null),
      'unfinished',count(*) filter(where email_confirmed_at is not null and onboarded_at is null),
      'inactive',count(*) filter(where onboarded_at is not null and not activated),
      'no_checkout',count(*) filter(where 'view'=any(steps) and not checkout),
      'no_payment',count(*) filter(where checkout and not paying),
      'transactions',(select jsonb_build_object(
        'first',count(*) filter(where sequence=1),
        'renewals',count(*) filter(where sequence>1))
        from verified where (paid_at at time zone 'Africa/Johannesburg')::date between first_day and last_day)
    ) from cohort
  );
end $$;
