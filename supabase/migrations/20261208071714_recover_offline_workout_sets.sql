-- A stale device must never shorten an already checkpointed duration.
create or replace function public.finish_workout(p_log uuid,p_duration int,p_day date,p_prs jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare current_log public.workout_logs; record_row record;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 select * into current_log from public.workout_logs where id=p_log and client_id=auth.uid() for update;
 if not found or current_log.cancelled_at is not null then raise exception 'Workout not found'; end if;
 if current_log.completed_at is not null then return; end if;
 if not exists(select 1 from public.logged_sets s where s.log_id=p_log and s.client_id=auth.uid()
   and s.completed is true and s.set_type<>'warmup' and (coalesce(s.reps,0)>0 or coalesce(s.reps_left,0)>0)
   and not ((case when s.programme_exercise_id is not null then 'pe_'||s.programme_exercise_id::text else 'nm_'||s.exercise_name end)=any(current_log.excluded_exercises))) then
   raise exception 'Log at least one working set, or cancel this workout';
 end if;
 update public.workout_logs set completed_at=now(),duration_sec=greatest(coalesce(current_log.duration_sec,0),greatest(0,least(coalesce(p_duration,0),604800))) where id=p_log and client_id=auth.uid();
 if not found then raise exception 'Could not finish workout'; end if;
 insert into public.habits(user_id,day,worked_out) values(auth.uid(),p_day,true)
 on conflict(user_id,day) do update set worked_out=true;
 for record_row in select distinct exercise_name from public.logged_sets where log_id=p_log and client_id=auth.uid() order by exercise_name loop
  perform public.refresh_exercise_records(record_row.exercise_name);
 end loop;
end $$;

-- Only invoked after the person reviews a specific queued set. The original
-- mutation receipt protects against duplicates and delayed sync retries.
create function public.recover_finished_workout_set(p_id uuid,p_payload jsonb,p_duration integer default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); prior public.log_sync_receipts; w public.workout_logs; s public.logged_sets;
 key text; ex uuid; pe uuid;
begin
 if uid is null then raise exception 'Sign in first'; end if;
 if p_id is null or p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>16000 or (p_duration is not null and p_duration not between 0 and 604800) then raise exception 'Invalid recovery request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_id::text,0));
 select * into prior from public.log_sync_receipts where user_id=uid and mutation_id=p_id;
 if found and (prior.kind<>'set' or prior.payload<>p_payload) then raise exception 'This saved entry has different details'; end if;
 select * into w from public.workout_logs where id=(p_payload->>'log_id')::uuid and client_id=uid for update;
 if not found or w.cancelled_at is not null then raise exception 'This workout is cancelled or unavailable'; end if;
 if w.completed_at is null then raise exception 'This workout is still active. Sync it normally instead'; end if;
 if prior.mutation_id is not null then
  select * into s from public.logged_sets where id=p_id and client_id=uid and log_id=w.id;
  if not found then raise exception 'This set was previously removed. It remains on this device for review'; end if;
 else
  ex:=(p_payload->>'exercise_id')::uuid; pe:=(p_payload->>'programme_exercise_id')::uuid;
  key:=case when pe is not null then 'pe_'||pe::text else 'nm_'||(p_payload->>'exercise_name') end;
  if key=any(coalesce(w.excluded_exercises,'{}')) then raise exception 'This exercise was removed from the workout. Review it in history'; end if;
  if pe is not null and not exists(select 1 from public.programme_exercises where id=pe and client_id=uid and day_id=w.day_id) then raise exception 'This exercise has changed. Review it in history'; end if;
  if jsonb_typeof(w.session_plan)='array' and (not exists(select 1 from jsonb_array_elements(w.session_plan) item where item->>'key'=key) or exists(select 1 from jsonb_array_elements(w.session_plan) item where item->>'key'=key and (item->>'exerciseId' is distinct from p_payload->>'exercise_id' or item->>'name' is distinct from p_payload->>'exercise_name'))) then raise exception 'This exercise has changed. Review it in history'; end if;
  if ex is not null and not exists(select 1 from public.exercises where id=ex and (owner_user_id is null or owner_user_id=uid)) then raise exception 'This exercise is unavailable'; end if;
  if p_payload->>'exercise_name' is null or p_payload->>'set_number' is null or p_payload->>'reps' is null or length(trim(p_payload->>'exercise_name')) not between 1 and 100 or (p_payload->>'set_number')::int not between 1 and 1000 or (p_payload->>'reps')::int not between 1 and 1000 or coalesce((p_payload->>'weight')::numeric,0) not between 0 and 9999.99 then raise exception 'Invalid set values'; end if;
  if p_payload->>'reps_left' is not null and ((p_payload->>'reps_left')::int not between 1 and 1000 or coalesce((p_payload->>'weight_left')::numeric,0) not between 0 and 9999.99) then raise exception 'Invalid paired set'; end if;
  if exists(select 1 from public.logged_sets where id=p_id or (log_id=w.id and client_id=uid and programme_exercise_id is not distinct from pe and exercise_name=p_payload->>'exercise_name' and set_number=(p_payload->>'set_number')::int)) then raise exception 'A set with this number already exists. Compare it in workout history'; end if;
  insert into public.logged_sets(id,client_id,log_id,exercise_name,exercise_id,programme_exercise_id,set_number,set_type,rir,weight,reps,weight_left,reps_left,target_rep_min,target_rep_max,target_rir,completed)
  values(p_id,uid,w.id,trim(p_payload->>'exercise_name'),ex,pe,(p_payload->>'set_number')::int,'normal',(p_payload->>'rir')::int,(p_payload->>'weight')::numeric,(p_payload->>'reps')::int,(p_payload->>'weight_left')::numeric,(p_payload->>'reps_left')::int,(p_payload->>'target_rep_min')::int,(p_payload->>'target_rep_max')::int,(p_payload->>'target_rir')::int,true) returning * into s;
  insert into public.log_sync_receipts(user_id,mutation_id,kind,payload) values(uid,p_id,'set',p_payload);
  perform public.refresh_exercise_records(s.exercise_name);
 end if;
 if p_duration is not null then
  update public.workout_logs set duration_sec=greatest(coalesce(duration_sec,0),p_duration) where id=w.id and client_id=uid;
  if not found then raise exception 'Could not preserve workout duration'; end if;
 end if;
 return jsonb_build_object('status','synced','record',to_jsonb(s));
end $$;
revoke all on function public.recover_finished_workout_set(uuid,jsonb,integer) from public,anon;
grant execute on function public.recover_finished_workout_set(uuid,jsonb,integer) to authenticated;
