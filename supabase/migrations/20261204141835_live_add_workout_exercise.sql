-- Preserve the identity of past exercises: removed/replaced rows are retired,
-- never deleted, while new rows become effective on the user's local date.
alter table public.programme_exercises add column if not exists effective_from date;
alter table public.programme_exercises add column if not exists retired_on date;
alter table public.programme_days add column if not exists effective_from date;

create table public.coach_workout_edit_receipts (
 user_id uuid not null references public.users(id) on delete cascade,
 request_id uuid not null,
 operation text not null,
 args jsonb not null,
 result jsonb not null,
 created_at timestamptz not null default now(),
 primary key (user_id, request_id)
);
alter table public.coach_workout_edit_receipts enable row level security;
revoke all on public.coach_workout_edit_receipts from public, anon, authenticated;
grant select,insert on public.coach_workout_edit_receipts to service_role;

create function public.apply_live_workout_edit(
 p_user uuid, p_request uuid, p_operation text, p_args jsonb,
 p_programme uuid, p_day uuid, p_existing uuid, p_expected_exercise uuid,
 p_exercise uuid, p_sets integer, p_rep_min integer, p_rep_max integer,
 p_rest integer, p_patch jsonb, p_expected jsonb, p_effective date
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare d public.programme_days; old_row public.programme_exercises; added public.programme_exercises;
 ex public.exercises; receipt public.coach_workout_edit_receipts; n integer; volume integer; answer jsonb;
 item jsonb; eid uuid; sets integer; lo integer; hi integer; rest integer; ids uuid[]:='{}'; label_value text; entries jsonb:='[]'::jsonb;
begin
 if p_user is null or p_request is null or p_programme is null or p_operation is null or (p_day is null and p_operation<>'create_workout_day') or p_args is null
   or jsonb_typeof(p_args)<>'object' or p_operation not in ('add_workout_exercise','replace_workout_exercise','remove_workout_exercise','change_workout_targets','create_workout_day')
   or p_effective is null or abs(p_effective - (now() at time zone 'UTC')::date)>1 then
  raise exception 'Invalid workout edit';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('live-workout:'||p_user::text,0));
 select * into receipt from public.coach_workout_edit_receipts where user_id=p_user and request_id=p_request;
 if found then
  if receipt.operation<>p_operation or receipt.args<>p_args then raise exception 'Your request already has different details'; end if;
  return receipt.result;
 end if;
 -- Lock the programme and its day. The day lock also serializes foreign-key
 -- checks for new workout logs while an edit is in progress.
 perform 1 from public.workout_programmes where id=p_programme and client_id=p_user and is_active for update;
 if not found then raise exception 'Your training programme changed. Please try again'; end if;
 if p_operation='create_workout_day' then
  if p_args->>'programme_id' is distinct from p_programme::text or length(trim(coalesce(p_args->>'name',''))) not between 1 and 80
    or jsonb_typeof(p_args->'exercises') is distinct from 'array' then raise exception 'Choose a name and 1–8 exercises for the workout'; end if;
  if jsonb_array_length(p_args->'exercises') not between 1 and 8 then raise exception 'Choose a name and 1–8 exercises for the workout'; end if;
  if exists(select 1 from public.workout_logs where client_id=p_user and completed_at is null and cancelled_at is null) then raise exception 'Finish or cancel your current workout before changing your programme'; end if;
  select count(*) into n from public.programme_days where programme_id=p_programme and client_id=p_user;
  if n>=6 then raise exception 'Keep your programme to at most 6 workout days'; end if;
  volume:=0;
  for item in select value from jsonb_array_elements(p_args->'exercises') loop
   if jsonb_typeof(item)<>'object' or exists(select 1 from jsonb_object_keys(item) k where k not in ('exercise_id','sets','rep_min','rep_max','rest_seconds')) then raise exception 'Choose valid exercises and targets'; end if;
   eid:=(item->>'exercise_id')::uuid; sets:=(item->>'sets')::integer; lo:=(item->>'rep_min')::integer; hi:=(item->>'rep_max')::integer; rest:=(item->>'rest_seconds')::integer;
   if eid is null or sets is null or lo is null or hi is null or rest is null or sets not between 1 and 4 or lo not between 5 and 20 or hi not between 5 and 20 or lo>hi or rest not between 45 and 180 then raise exception 'Use valid sets, reps and rest'; end if;
   if eid=any(ids) or not exists(select 1 from public.exercises where id=eid and is_custom is false) then raise exception 'Choose distinct exercises from the library'; end if;
   ids:=array_append(ids,eid); volume:=volume+sets;
  end loop;
  if volume>24 then raise exception 'Keep each workout to at most 24 working sets'; end if;
  select chr(65+i) into label_value from generate_series(0,25) i where not exists(select 1 from public.programme_days where programme_id=p_programme and upper(label)=chr(65+i)) order by i limit 1;
  insert into public.programme_days(client_id,programme_id,name,label,sort_order,effective_from)
   values(p_user,p_programme,trim(p_args->>'name'),label_value,coalesce((select max(sort_order)+1 from public.programme_days where programme_id=p_programme),0),p_effective) returning * into d;
  n:=0;
  for item in select value from jsonb_array_elements(p_args->'exercises') loop
   select * into ex from public.exercises where id=(item->>'exercise_id')::uuid;
   sets:=(item->>'sets')::integer;lo:=(item->>'rep_min')::integer;hi:=(item->>'rep_max')::integer;rest:=(item->>'rest_seconds')::integer;
   insert into public.programme_exercises(client_id,day_id,exercise_id,name,target_sets,target_reps,rep_min,rep_max,target_rir,rest_seconds,movement_pattern,sort_order,effective_from)
    values(p_user,d.id,ex.id,ex.name,sets,lo||'-'||hi,lo,hi,2,rest,ex.movement_pattern,n,p_effective) returning * into added;
   entries:=entries||jsonb_build_array(jsonb_build_object('id',added.id,'name',added.name,'target_sets',added.target_sets,'target_reps',added.target_reps)); n:=n+1;
  end loop;
  update public.workout_programmes set days_per_week=(select count(*) from public.programme_days where programme_id=p_programme and client_id=p_user) where id=p_programme;
  answer:=jsonb_build_object('status','updated','operation',p_operation,'workout',d.name,'day_id',d.id,'exercises',entries);
  insert into public.coach_workout_edit_receipts(user_id,request_id,operation,args,result) values(p_user,p_request,p_operation,p_args,answer);
  return answer;
 end if;
 select * into d from public.programme_days where id=p_day and programme_id=p_programme and client_id=p_user for update;
 if not found then raise exception 'Choose a workout from your current programme'; end if;
 if exists(select 1 from public.workout_logs where client_id=p_user and completed_at is null and cancelled_at is null) then
  raise exception 'Finish or cancel your current workout before changing your programme';
 end if;
 if p_operation<>'add_workout_exercise' then
  select * into old_row from public.programme_exercises where id=p_existing and day_id=p_day and client_id=p_user and retired_on is null for update;
  if not found or old_row.exercise_id is distinct from p_expected_exercise then raise exception 'Your exercise changed. Please try again'; end if;
  if jsonb_build_object('target_sets',old_row.target_sets,'target_reps',old_row.target_reps,'rep_min',old_row.rep_min,'rep_max',old_row.rep_max,'rest_seconds',old_row.rest_seconds) is distinct from p_expected then raise exception 'Your exercise changed. Please try again'; end if;
 end if;
 select count(*),coalesce(sum(target_sets),0) into n,volume from public.programme_exercises where day_id=p_day and client_id=p_user and retired_on is null;
 if p_operation in ('add_workout_exercise','replace_workout_exercise') then
  if p_exercise is null or p_sets is null or p_rep_min is null or p_rep_max is null or p_rest is null or p_sets not between 1 and 4 or p_rep_min not between 5 and 20 or p_rep_max not between 5 and 20 or p_rep_min>p_rep_max or p_rest not between 45 and 180 then raise exception 'Use valid sets, reps and rest'; end if;
  select * into ex from public.exercises where id=p_exercise and is_custom is false;
  if not found then raise exception 'Choose an exercise from the library'; end if;
  if exists(select 1 from public.programme_exercises where day_id=p_day and client_id=p_user and retired_on is null and exercise_id=p_exercise and id is distinct from p_existing) then raise exception 'That exercise is already in this workout'; end if;
  if p_operation='replace_workout_exercise' and p_exercise=old_row.exercise_id then raise exception 'Choose a different exercise to replace it'; end if;
  if p_operation='add_workout_exercise' and n>=8 then raise exception 'Keep each workout to at most 8 exercises'; end if;
  if volume + p_sets - (case when p_operation='replace_workout_exercise' then coalesce(old_row.target_sets,0) else 0 end) > greatest(24,volume) then raise exception 'Keep each workout to at most 24 working sets'; end if;
 end if;
 if p_operation='remove_workout_exercise' and n<=1 then raise exception 'Keep at least one exercise in the workout'; end if;
 if p_operation in ('replace_workout_exercise','remove_workout_exercise') then
  update public.programme_exercises set retired_on=p_effective where id=old_row.id;
 end if;
 if p_operation in ('add_workout_exercise','replace_workout_exercise') then
  insert into public.programme_exercises(client_id,day_id,exercise_id,name,target_sets,target_reps,rep_min,rep_max,target_rir,rest_seconds,movement_pattern,sort_order,effective_from)
  values(p_user,p_day,ex.id,ex.name,p_sets,p_rep_min||'-'||p_rep_max,p_rep_min,p_rep_max,2,p_rest,ex.movement_pattern,
   case when p_operation='replace_workout_exercise' then old_row.sort_order else coalesce((select max(sort_order)+1 from public.programme_exercises where day_id=p_day and client_id=p_user and retired_on is null),0) end,p_effective)
  returning * into added;
  answer:=jsonb_build_object('status','updated','operation',p_operation,'workout',d.name,'exercise',jsonb_build_object('id',added.id,'name',added.name,'target_sets',added.target_sets,'target_reps',added.target_reps,'rest_seconds',added.rest_seconds),'previous_exercise',case when p_operation='replace_workout_exercise' then old_row.name else null end);
 elsif p_operation='remove_workout_exercise' then
  answer:=jsonb_build_object('status','updated','operation',p_operation,'workout',d.name,'exercise',jsonb_build_object('id',old_row.id,'name',old_row.name));
 else
  if p_patch is null or jsonb_typeof(p_patch)<>'object' or p_patch='{}'::jsonb or exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('target_sets','target_reps','rep_min','rep_max','rest_seconds')) then raise exception 'Choose valid exercise targets'; end if;
  if (p_patch ? 'target_sets') and ((p_patch->>'target_sets')::int not between 1 and 4 or volume-coalesce(old_row.target_sets,0)+(p_patch->>'target_sets')::int>greatest(24,volume)) then raise exception 'Keep each workout to at most 24 working sets'; end if;
  if (p_patch ? 'rep_min')<>(p_patch ? 'rep_max') or ((p_patch ? 'rep_min') and ((p_patch->>'rep_min')::int not between 5 and 20 or (p_patch->>'rep_max')::int not between 5 and 20 or (p_patch->>'rep_min')::int>(p_patch->>'rep_max')::int)) then raise exception 'Use a rep range from 5 to 20'; end if;
  if (p_patch ? 'rest_seconds') and (p_patch->>'rest_seconds')::int not between 45 and 180 then raise exception 'Use 45–180 seconds of rest'; end if;
  update public.programme_exercises set target_sets=case when p_patch ? 'target_sets' then (p_patch->>'target_sets')::int else target_sets end,
    rep_min=case when p_patch ? 'rep_min' then (p_patch->>'rep_min')::int else rep_min end,
    rep_max=case when p_patch ? 'rep_max' then (p_patch->>'rep_max')::int else rep_max end,
    target_reps=case when p_patch ? 'rep_min' then (p_patch->>'rep_min')||'-'||(p_patch->>'rep_max') else target_reps end,
    rest_seconds=case when p_patch ? 'rest_seconds' then (p_patch->>'rest_seconds')::int else rest_seconds end
    where id=old_row.id returning * into added;
  answer:=jsonb_build_object('status','updated','operation',p_operation,'workout',d.name,'exercise',jsonb_build_object('id',added.id,'name',added.name,'target_sets',added.target_sets,'target_reps',added.target_reps,'rest_seconds',added.rest_seconds));
 end if;
 insert into public.coach_workout_edit_receipts(user_id,request_id,operation,args,result) values(p_user,p_request,p_operation,p_args,answer);
 return answer;
end $$;
revoke all on function public.apply_live_workout_edit(uuid,uuid,text,jsonb,uuid,uuid,uuid,uuid,uuid,integer,integer,integer,integer,jsonb,jsonb,date) from public,anon,authenticated;
grant execute on function public.apply_live_workout_edit(uuid,uuid,text,jsonb,uuid,uuid,uuid,uuid,uuid,integer,integer,integer,integer,jsonb,jsonb,date) to service_role;

-- Old PWA versions automatically apply voice drafts. Reject only a Live workout
-- replacement unless the specific draft was confirmed through the review RPC.
create function public.guard_live_workout_review() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.kind='workout' and old.status='draft' and new.status='applied'
    and exists(select 1 from public.coach_turns where id=old.turn_id and user_id=old.user_id and prompt='[voice]')
    and current_setting('gymiq.confirmed_live_workout',true) is distinct from old.id::text then
  raise exception 'Please review this workout before replacing your programme';
 end if;
 return new;
end $$;
create trigger require_live_workout_review before update of status on public.coach_actions
 for each row execute function public.guard_live_workout_review();

create function public.confirm_live_workout(p_id uuid,p_discard boolean default false) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_id is null or auth.uid() is null then raise exception 'Sign in to review this workout'; end if;
 perform set_config('gymiq.confirmed_live_workout',p_id::text,true);
 result:=public.apply_coach_action(p_id,p_discard);
 perform set_config('gymiq.confirmed_live_workout','',true);
 return result;
end $$;
revoke all on function public.confirm_live_workout(uuid,boolean) from public,anon;
grant execute on function public.confirm_live_workout(uuid,boolean) to authenticated;
