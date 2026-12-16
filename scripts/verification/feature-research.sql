-- Fake participants only. Roll back all fixtures.
begin;
do $$
declare
  owner_id uuid;
  me uuid:=gen_random_uuid();
  other_id uuid:=gen_random_uuid();
  ids uuid[]:=array[me,other_id,gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  who uuid;
  report jsonb;
  today date:=(now() at time zone 'Africa/Johannesburg')::date;
  sample jsonb;
begin
  select user_id into strict owner_id from public.owner_dashboard_access where enabled limit 1;
  foreach who in array ids loop
    insert into auth.users(id,email,created_at,updated_at,raw_user_meta_data)
      values(who,who::text||'@example.invalid',now(),now(),'{"name":"Feature QA","consent":true}');
  end loop;
  perform set_config('request.jwt.claim.sub',me::text,true);
  set local role authenticated;
  if public.research_choice(me) is distinct from 'unset' or public.record_free_feature(me,'food') then raise exception 'Active before opt in'; end if;
  if public.research_choice(me,true) is distinct from 'on' then raise exception 'Cannot opt in'; end if;
  if public.record_free_feature(me,'arbitrary') or public.record_free_feature(other_id,'food') then raise exception 'Invalid activity accepted'; end if;
  begin
    perform public.research_choice(other_id,true);
    raise exception 'Cross-user preference write';
  exception when insufficient_privilege then null;end;
  begin
    perform public.owner_feature_report();
    raise exception 'Customer saw owner report';
  exception when insufficient_privilege then null;end;
  begin
    perform 1 from gymiq_research.feature_days;
    raise exception 'Customer read raw activity';
  exception when insufficient_privilege then null;end;
  perform public.record_free_feature(me,'food');
  perform public.record_free_feature(me,'food');
  reset role;
  if (select count(*) from gymiq_research.feature_days where user_id=me)<>1 then raise exception 'Duplicate or missing event';end if;
  insert into public.memberships(user_id,kind,expires_at) values(me,'trial',now()+interval '1 day');
  set local role authenticated;
  if public.record_free_feature(me,'sets') then raise exception 'Premium counted'; end if;
  perform public.research_choice(me,false);
  reset role;
  if exists(select from gymiq_research.feature_days where user_id=me) then raise exception 'Withdrawal failed';end if;
  update public.memberships set expires_at=now()-interval '1 day' where user_id=me;
  foreach who in array ids loop
    perform set_config('request.jwt.claim.sub',who::text,true);
    set local role authenticated;
    perform public.research_choice(who,true);
    if not public.record_free_feature(who,'food') then raise exception 'Free usage missing';end if;
    reset role;
    insert into gymiq_research.feature_days select who,today-i,'food' from generate_series(1,7) as i;
    insert into gymiq_research.feature_days values(who,today-12,'food'),(who,today-27,'food'),(who,today-29,'food');
  end loop;
  insert into gymiq_research.feature_days values(me,today-1,'run');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  report:=public.owner_feature_report();
  if report::text like '%'||me::text||'%' then raise exception 'Exposed participant';end if;
  select f into sample from jsonb_array_elements(report->'features') f where f->>'feature'='food';
  if sample is null or (sample->>'regular')::int<5 or (sample->>'daily')::int<5
    or (sample->>'frequent')::int<5 or (sample->>'user_days')::int<45 then raise exception 'Wrong repeat counts';end if;
  reset role;
  if exists(select from gymiq_research.feature_days where user_id=any(ids) and day<today-28) then raise exception 'Retention failed';end if;
end $$;
rollback;
select 'Optional participation, ownership, paid exclusions, daily deduplication, deletion and reporting passed' as verification;
