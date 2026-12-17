-- Pure reporting. No changes to customer charges, subscriptions or access.
create schema gymiq_finance;
revoke all on schema gymiq_finance from public, anon, authenticated;
grant usage on schema gymiq_finance to service_role, authenticated;

create table gymiq_finance.test_payments(checkout_id text primary key);
-- Owner confirmed the December 9 live checkout was a test. Keep its ID private.
insert into gymiq_finance.test_payments
select checkout_id from public.membership_payments
where encode(sha256(convert_to(checkout_id,'UTF8')),'hex')='273ac303778777578d6a4f2b9c74893b1d19643b57b76ede7a311b0e30c1807f';

create table gymiq_finance.assumptions(
  singleton boolean primary key default true check(singleton),
  version int not null default 1,
  fixed_zar numeric(12,2) check(fixed_zar between 0 and 999999999),
  zar_per_usd numeric(8,4) not null default 18 check(zar_per_usd between 0.0001 and 1000),
  fee_pct numeric(5,2) not null default 6 check(fee_pct between 0 and 100)
);
insert into gymiq_finance.assumptions default values;
alter table gymiq_finance.test_payments enable row level security;
alter table gymiq_finance.assumptions enable row level security;
create policy manage_tests on gymiq_finance.test_payments for all to postgres using (true) with check (true);
create policy manage_assumptions on gymiq_finance.assumptions for all to postgres using (true) with check (true);
revoke all on all tables in schema gymiq_finance from public,anon,authenticated;
grant select on all tables in schema gymiq_finance to service_role;

create function gymiq_finance.save_assumptions(p_version int,p_fixed numeric,p_fx numeric,p_fee numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare saved jsonb;
begin
  if public.owner_has_app_access() is not true then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  update gymiq_finance.assumptions as a
    set fixed_zar=p_fixed, zar_per_usd=p_fx, fee_pct=p_fee, version=version+1
    where version=p_version returning to_jsonb(a)-'singleton' into saved;
  if not found then raise exception 'Refresh assumptions' using errcode='P0002'; end if;
  return saved;
end $$;

create function public.save_owner_profit_settings(p_version int,p_fixed numeric,p_fx numeric,p_fee numeric)
returns jsonb language sql security invoker set search_path='' as $$
  select gymiq_finance.save_assumptions(p_version,p_fixed,p_fx,p_fee);
$$;
revoke all on function gymiq_finance.save_assumptions(int,numeric,numeric,numeric),
 public.save_owner_profit_settings(int,numeric,numeric,numeric) from public,anon,authenticated;
grant execute on function gymiq_finance.save_assumptions(int,numeric,numeric,numeric),
 public.save_owner_profit_settings(int,numeric,numeric,numeric) to authenticated;

-- Aggregate only. Use all logged AI usage, including owner usage that still costs money.
-- Separate pricing periods for scans and speech, even across a rolling window.
create function gymiq_finance.metering(since timestamptz)
returns jsonb language sql stable security invoker set search_path='' as $$
  with live as (
    select count(*) as turns, count(*) filter(where incomplete) as incomplete,
      sum(input_text) as input_text, sum(input_audio) as input_audio, sum(input_video) as input_video,
      sum(output_text) as output_text, sum(output_audio) as output_audio
    from public.live_coach_usage where created_at between since and now()
  ), photo as (
    select count(*) as scans, count(*) filter(where coalesce(total_tokens,0)=0) as unknown,
      sum(coalesce(input_tokens,0)*mult) as weighted_input,
      sum((coalesce(output_tokens,0)+coalesce(thinking_tokens,0))*mult) as weighted_output
    from public.photo_scan_provider_requests
    cross join lateral (select case when created_at < timestamptz '2027-01-01 00:00:00+00' then 1 else 2 end as mult) f
    where created_at between since and now()
  ), speech as (
    select sum(chars * case when created_at < timestamptz '2027-01-01 00:00:00+00' then 1 else 2 end) as weighted_chars
    from public.coach_speech_usage where created_at between since and now()
  )
  select jsonb_build_object(
    'live',to_jsonb(live),'photo',to_jsonb(photo),'speech',to_jsonb(speech),
    'chat_tokens',(select sum(total_tokens) from public.coach_turns where created_at between since and now()),
    'review_tokens',(select sum(total_tokens) from public.ai_review_attempts where created_at between since and now()),
    'searches',(select count(*) from public.insight_search_requests where created_at between since and now())
  ) from live,photo,speech;
$$;
revoke all on function gymiq_finance.metering(timestamptz) from public,anon,authenticated;
grant execute on function gymiq_finance.metering(timestamptz) to service_role;

-- Extend the verified service-only report so counts and totals share one snapshot.
CREATE OR REPLACE FUNCTION public.owner_dashboard_report(p_actor uuid, p_search text DEFAULT ''::text, p_page integer DEFAULT 0, p_status text DEFAULT 'all'::text, p_include_test boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare answer jsonb;today date:=(now() at time zone 'Africa/Johannesburg')::date;
 since timestamptz:=(today-29)::timestamp at time zone 'Africa/Johannesburg';
begin
 if p_actor is null or not exists(select 1 from public.owner_dashboard_access where user_id=p_actor and enabled) then raise exception 'Owner access required' using errcode='42501';end if;
 if p_status not in ('all','paid','trial','invite','expired','none') or p_status is null then raise exception 'Invalid membership filter';end if;
 with people as materialized(
  select u.id,u.name,u.email,u.created_at,
   coalesce(r.source,'unknown') as source,
   exists(select 1 from public.owner_reporting_exclusions x where x.user_id=u.id)
    or exists(select 1 from public.owner_dashboard_access x where x.user_id=u.id)
    or exists(select 1 from public.workout_logs w where w.client_id=u.id and w.note like 'GYMIQ_MOCK_%') as excluded,
   greatest(m.expires_at,g.expires_at) as expires_at,
   case when g.expires_at>now() and g.expires_at>=coalesce(m.expires_at,now()) then 'invite' when m.expires_at<=now() then 'expired' when m.kind='paid' and exists(select 1 from public.membership_payments p where p.user_id=u.id and p.mode='live' and not exists(select 1 from gymiq_finance.test_payments t where t.checkout_id=p.checkout_id) and p.paid_at<=now() and p.payment_id is not null and p.currency='ZAR') then 'paid' when m.kind='trial' then 'trial' else 'none' end as membership
  from public.users u left join public.memberships m on m.user_id=u.id left join lateral(select max(g.expires_at) as expires_at from public.premium_access_grants g join public.premium_access_codes c on c.id=g.code_id where g.user_id=u.id and c.revoked_at is null and g.expires_at>now())g on true left join public.signup_referrals r on r.user_id=u.id
 ), workouts as materialized(
  select w.client_id as user_id,w.completed_at as at from public.workout_logs w
  where w.completed_at<=now() and w.cancelled_at is null and coalesce(w.note,'') not like 'GYMIQ_MOCK_%'
 ), activity as materialized(
  select user_id,at from workouts union all
  select user_id,created_at from public.calorie_transactions where kind='food' and created_at<=now() and coalesce(meal_snapshot->>'mock_batch','')=''
 ), activity_days as materialized(
  select distinct user_id,(at at time zone 'Africa/Johannesburg')::date as day from activity
 ), payments as materialized(
  select p.*,row_number() over(partition by p.user_id order by p.paid_at,p.checkout_id) as purchase_number
  from public.membership_payments p join people u on u.id=p.user_id and not u.excluded
  where p.mode='live' and not exists(select 1 from gymiq_finance.test_payments t where t.checkout_id=p.checkout_id) and p.paid_at<=now() and p.payment_id is not null and p.currency='ZAR'
 ), training_totals as(select user_id,count(*) as completed_workouts from workouts group by user_id),
 activity_totals as(select user_id,max(at) as last_activity,bool_or((at at time zone 'Africa/Johannesburg')::date>=today-6) as active7,bool_or((at at time zone 'Africa/Johannesburg')::date>=today-29) as active30 from activity group by user_id),
 payment_totals as(select user_id,count(*) as live_payments from payments group by user_id),
 details as materialized(
  select u.*,a.last_activity,coalesce(w.completed_workouts,0) as completed_workouts,coalesce(p.live_payments,0) as live_payments,coalesce(a.active7,false) as active7,coalesce(a.active30,false) as active30
  from people u left join activity_totals a on a.user_id=u.id left join training_totals w on w.user_id=u.id left join payment_totals p on p.user_id=u.id
 ), filtered as materialized(
  select * from details where (p_include_test or not excluded)
  and (p_status='all' or membership=p_status)
  and (coalesce(p_search,'')='' or position(lower(left(p_search,100)) in lower(coalesce(name,'')||' '||coalesce(email,'')))>0)
 ), cohort as(
  select u.id,u.created_at from people u where not excluded and (u.created_at at time zone 'Africa/Johannesburg')::date between today-20 and today-14
 ), cohort_result as(
  select count(*) as eligible,count(*) filter(where exists(select 1 from activity_days d where d.user_id=c.id and d.day between (c.created_at at time zone 'Africa/Johannesburg')::date+7 and (c.created_at at time zone 'Africa/Johannesburg')::date+13)) as returned from cohort c
 ), summary as(
  select jsonb_build_object(
   'total_users',count(*),'signups_7d',count(*) filter(where (created_at at time zone 'Africa/Johannesburg')::date>=today-6),
   'active_7d',count(*) filter(where active7),
   'active_30d',count(*) filter(where active30),
   'paying_members',count(*) filter(where membership='paid'),'invite_members',(select count(*) from people where not excluded and membership='invite'),'trial_members',count(*) filter(where membership='trial'),'expired_members',count(*) filter(where membership='expired'),
   'renewals_due_7d',count(*) filter(where membership='paid' and expires_at<=now()+interval '7 days'),
   'first_workout_completed',count(*) filter(where completed_workouts>0),
   'revenue_30d_cents',coalesce((select sum(amount) from payments where (paid_at at time zone 'Africa/Johannesburg')::date>=today-29),0),
   'revenue_total_cents',coalesce((select sum(amount) from payments),0),
   'renewal_payments_30d',(select count(*) from payments where purchase_number>1 and (paid_at at time zone 'Africa/Johannesburg')::date>=today-29),
   'week2_cohort',(select eligible from cohort_result),'week2_returned',(select returned from cohort_result)
  ) as value from details where not excluded
 ), signup_counts as(select (created_at at time zone 'Africa/Johannesburg')::date as day,count(*) as n from people where not excluded group by 1),
 active_counts as(select a.day,count(*) as n from activity_days a join people u on u.id=a.user_id and not u.excluded where a.day>=today-27 group by a.day),
 daily as(
  select calendar.day::date as day,coalesce(s.n,0) as signups,coalesce(a.n,0) as active
  from generate_series(today-27,today,interval '1 day') as calendar(day) left join signup_counts s on s.day=calendar.day::date left join active_counts a on a.day=calendar.day::date
 ), sources as(
  select source,count(*) as signups,count(*) filter(where membership='paid') as paying_members from people where not excluded group by source
 ), reservations as materialized (
  select l.id,l.seconds_reserved from public.live_coach_leases l
   join people u on u.id=l.user_id and not u.excluded
   where l.issued and l.created_at between since and now()
 ), reliability as(
  select kind,sum(occurrences) as reports,count(distinct i.user_id) as affected_users from public.client_issue_days i join people u on u.id=i.user_id and not u.excluded where i.day>=today-27 group by kind
 )
 select jsonb_build_object('as_of',now(),'timezone','Africa/Johannesburg','summary',(select value from summary),
  'profit', jsonb_build_object(
    'from',today-29,'through',today,
    'settings',(select to_jsonb(a)-'singleton' from gymiq_finance.assumptions a),
    'charges',(select count(*) from payments where paid_at>=since),
    'refund_cents',(select coalesce(sum(r.amount),0) from public.yoco_refund_events r
      join payments p using(checkout_id) where r.event_type='refund.succeeded'
      and r.mode='live' and r.currency='ZAR' and r.received_at between since and now()),
    'usage',gymiq_finance.metering(since),
    'customer_seconds',(select coalesce(sum(seconds_reserved),0) from reservations),
    'customer_live',(select jsonb_build_object(
      'input_text',sum(input_text),'input_audio',sum(input_audio),'input_video',sum(input_video),
      'output_text',sum(output_text),'output_audio',sum(output_audio))
      from public.live_coach_usage u join reservations r on r.id=u.lease_id
      where u.created_at between since and now())
  ),
  'excluded_accounts',(select count(*) from people where excluded),
  'users',coalesce((select jsonb_agg(to_jsonb(rows)) from(select id,name,email,created_at,source,excluded,membership,expires_at,last_activity,completed_workouts,live_payments from filtered order by created_at desc,id limit 25 offset least(100000,greatest(0,coalesce(p_page,0)))*25)rows),'[]'::jsonb),
  'user_count',(select count(*) from filtered),'page',least(100000,greatest(0,coalesce(p_page,0))),
  'daily',coalesce((select jsonb_agg(to_jsonb(d) order by day) from daily d),'[]'::jsonb),
  'sources',coalesce((select jsonb_agg(to_jsonb(s) order by signups desc,source) from sources s),'[]'::jsonb),
  'reliability',coalesce((select jsonb_agg(to_jsonb(r)) from reliability r),'[]'::jsonb)) into answer;
 return answer;
end $function$
;
revoke all on function public.owner_dashboard_report(uuid,text,int,text,boolean) from public,anon,authenticated;
grant execute on function public.owner_dashboard_report(uuid,text,int,text,boolean) to service_role;
