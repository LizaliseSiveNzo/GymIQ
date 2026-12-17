-- Transactional owner report regression. Never commit test data.
begin;
do $$
declare
  owner_id uuid;
  customer uuid:=gen_random_uuid();
  before_report jsonb;
  report jsonb;
  saved jsonb;
  revision int;
begin
  select user_id into strict owner_id from public.owner_dashboard_access where enabled limit 1;
  set local role service_role;
  before_report:=public.owner_dashboard_report(owner_id);
  reset role;
  revision:=(before_report#>>'{profit,settings,version}')::int;
  if revision is null then raise exception 'Missing settings'; end if;
  insert into auth.users(id,email,created_at,updated_at,raw_user_meta_data)
    values(customer,customer::text||'@example.invalid',now(),now(),'{"name":"Finance QA","consent":true}');
  insert into public.memberships(user_id,kind,expires_at) values(customer,'paid',now()+interval '10 days')
    on conflict(user_id) do update set kind=excluded.kind,expires_at=excluded.expires_at;
  insert into public.membership_payments(checkout_id,user_id,amount,currency,mode,payment_id,paid_at) values
    (customer||'-real',customer,10000,'ZAR','live',customer||'-charge',now()),
    (customer||'-old',customer,10000,'ZAR','live',customer||'-previous',now()-interval '31 days'),
    (customer||'-test',customer,10000,'ZAR','live',customer||'-qa',now()),
    (customer||'-pending',customer,10000,'ZAR','live',null,null);
  insert into gymiq_finance.test_payments values(customer||'-test');
  insert into public.yoco_refund_events(event_id,checkout_id,event_type,amount,currency,mode,received_at) values
    (customer||'-success',customer||'-old','refund.succeeded',1500,'ZAR','live',now()),
    (customer||'-fail',customer||'-real','refund.failed',2400,'ZAR','live',now()),
    (customer||'-test',customer||'-test','refund.succeeded',3100,'ZAR','live',now());
  perform set_config('request.jwt.claim.sub',customer::text,true);
  set local role authenticated;
  begin
    perform public.save_owner_profit_settings(revision,100,18,6);
    raise exception 'Non-owner write';
  exception when insufficient_privilege then null; end;
  begin
    perform public.owner_dashboard_report(owner_id);
    raise exception 'Direct report access';
  exception when insufficient_privilege then null; end;
  begin
    perform * from gymiq_finance.assumptions;
    raise exception 'Direct settings access';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  begin
    perform public.save_owner_profit_settings(revision,-50,18,6);
    raise exception 'Negative costs allowed';
  exception when check_violation then null; end;
  saved:=public.save_owner_profit_settings(revision,500,18.5,5);
  begin
    perform public.save_owner_profit_settings(revision,0,18,6);
    raise exception 'Stale write';
  exception when no_data_found then null; end;
  reset role;
  set local role service_role;
  report:=public.owner_dashboard_report(owner_id,'something-else',0,'trial',true);
  if report#>'{profit,settings}' is distinct from saved or (saved->>'fixed_zar')::numeric is distinct from 500
    or (report#>>'{profit,charges}')::int is distinct from (before_report#>>'{profit,charges}')::int+1
    or (report#>>'{summary,revenue_30d_cents}')::int is distinct from (before_report#>>'{summary,revenue_30d_cents}')::int+10000
    or (report#>>'{summary,paying_members}')::int is distinct from (before_report#>>'{summary,paying_members}')::int+1
    or (report#>>'{profit,refund_cents}')::int is distinct from (before_report#>>'{profit,refund_cents}')::int+1500
    or report#>'{profit,usage,live,turns}' is null or (report->'profit')::text like '%'||customer::text||'%'
    then raise exception 'Snapshot mismatch'; end if;
  reset role;
  set local role authenticated;
  saved:=public.save_owner_profit_settings(revision+1,null,18,6);
  if saved->>'fixed_zar' is not null then raise exception 'Blank became zero'; end if;
  reset role;
end $$;
rollback;
select 'passed' as verification;
