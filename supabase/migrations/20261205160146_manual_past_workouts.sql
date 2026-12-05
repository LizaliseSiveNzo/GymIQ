-- A user can record that they trained without inventing sets or exercise PRs.
-- The local noon timestamp makes the chosen calendar day stable for the
-- supplied device timezone. A request id makes retries safe.
create function public.save_manual_past_workout(p_id uuid,p_day date,p_title text,p_offset integer default 0)
returns uuid language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); prior public.workout_logs; stamp timestamptz;
begin
 if uid is null then raise exception 'Sign in first'; end if;
 if p_id is null or p_day is null or p_title is null or length(trim(p_title)) not between 1 and 120
    or p_offset is null or p_offset not between -840 and 840
    or p_day >= (now()-make_interval(mins=>p_offset))::date then
   raise exception 'Choose a past day and enter a workout name.';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_id::text,0));
 select * into prior from public.workout_logs where id=p_id and client_id=uid for update;
 if found and (prior.day_id is not null or coalesce(prior.note,'') not like 'GYMIQ_MANUAL_ACTIVITY:%' or prior.completed_at is null or prior.cancelled_at is not null
     or exists(select 1 from public.logged_sets where log_id=p_id and client_id=uid)) then
   raise exception 'This workout cannot be changed here.';
 end if;
 if p_day < (now()-make_interval(mins=>p_offset))::date-365 and (not found or prior.log_date is distinct from p_day) then
   raise exception 'Choose a day within the last year.';
 end if;
 stamp:=(p_day::timestamp+interval '12 hours'+make_interval(mins=>p_offset)) at time zone 'UTC';
 if found then
   update public.workout_logs set log_date=p_day,note='GYMIQ_MANUAL_ACTIVITY:'||trim(p_title),created_at=stamp,completed_at=stamp
    where id=p_id and client_id=uid;
 else
   insert into public.workout_logs(id,client_id,day_id,log_date,note,created_at,completed_at,duration_sec)
    values(p_id,uid,null,p_day,'GYMIQ_MANUAL_ACTIVITY:'||trim(p_title),stamp,stamp,null);
 end if;
 return p_id;
end $$;
revoke all on function public.save_manual_past_workout(uuid,date,text,integer) from public,anon;
grant execute on function public.save_manual_past_workout(uuid,date,text,integer) to authenticated;

create function public.delete_manual_past_workout(p_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 delete from public.workout_logs w where w.id=p_id and w.client_id=auth.uid() and w.day_id is null
  and w.note like 'GYMIQ_MANUAL_ACTIVITY:%' and w.completed_at is not null and not exists(select 1 from public.logged_sets s where s.log_id=w.id and s.client_id=auth.uid());
 if not found then raise exception 'This workout cannot be removed here.'; end if;
end $$;
revoke all on function public.delete_manual_past_workout(uuid) from public,anon;
grant execute on function public.delete_manual_past_workout(uuid) to authenticated;

-- Include explicitly recorded activities in the calendar while leaving sets
-- empty. They never complete a scheduled programme day or create strength PRs.
create or replace function public.workout_week_activity(p_from date,p_to date,p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'day_id',w.day_id,
 'day',(w.completed_at-make_interval(mins=>p_offset))::date,'sets',coalesce(s.items,'[]'::jsonb),
 'manual',w.note like 'GYMIQ_MANUAL_ACTIVITY:%',
 'title',case when w.note like 'GYMIQ_MANUAL_ACTIVITY:%' then substr(w.note,23) else null end) order by w.completed_at),'[]')
 from public.workout_logs w cross join lateral(
 select jsonb_agg(jsonb_build_object('exercise_id',s.exercise_id,'name',s.exercise_name,'programme_exercise_id',s.programme_exercise_id)) items
 from public.logged_sets s where s.log_id=w.id and s.client_id=auth.uid() and s.completed=true
 and s.set_type<>'warmup' and (s.reps>0 or s.reps_left>0)
 and not(case when s.programme_exercise_id is not null then 'pe_'||s.programme_exercise_id::text else 'nm_'||s.exercise_name end=any(coalesce(w.excluded_exercises,'{}')))
 ) s where w.client_id=auth.uid() and w.cancelled_at is null and w.completed_at is not null and w.completed_at<=now()
 and (w.completed_at-make_interval(mins=>p_offset))::date between p_from and p_to
 and p_to-p_from between 0 and 20 and p_offset between -840 and 840
 and (s.items is not null or (w.day_id is null and w.note like 'GYMIQ_MANUAL_ACTIVITY:%'));
$$;
