create function public.rename_live_workout_day(p_user uuid,p_request uuid,p_programme uuid,p_day uuid,p_expected_name text,p_focus_areas text[])
returns jsonb language plpgsql security invoker set search_path='' as $$
declare d public.programme_days; receipt public.coach_workout_edit_receipts; args jsonb; answer jsonb; name_value text;
begin
 if p_user is null or p_request is null or p_programme is null or p_day is null or p_expected_name is null or p_focus_areas is null or cardinality(p_focus_areas) not between 1 and 3
   or exists(select 1 from unnest(p_focus_areas) a where a is null or a not in ('Chest','Back','Shoulders','Arms','Biceps','Triceps','Legs','Glutes','Abs','Core','Full Body','Upper Body','Lower Body','Cardio'))
   or (select count(distinct a) from unnest(p_focus_areas) a)<>cardinality(p_focus_areas)
   or (cardinality(p_focus_areas)>1 and p_focus_areas && array['Full Body','Upper Body','Lower Body','Cardio']) then
  raise exception 'Choose one to three distinct training areas for the workout name';
 end if;
 args:=jsonb_build_object('programme_day_id',p_day,'focus_areas',to_jsonb(p_focus_areas));
 perform pg_advisory_xact_lock(hashtextextended('live-workout:'||p_user::text,0));
 select * into receipt from public.coach_workout_edit_receipts where user_id=p_user and request_id=p_request;
 if found then
  if receipt.operation<>'rename_workout_day' or receipt.args<>args then raise exception 'Your request already has different details'; end if;
  return receipt.result;
 end if;
 perform 1 from public.workout_programmes where id=p_programme and client_id=p_user and is_active for update;
 if not found then raise exception 'Your training programme changed. Please try again'; end if;
 select * into d from public.programme_days where id=p_day and programme_id=p_programme and client_id=p_user for update;
 if not found then raise exception 'Choose a workout from your current programme'; end if;
 if d.name is distinct from p_expected_name then raise exception 'Your workout name changed. Please review it again'; end if;
 if exists(select 1 from public.workout_logs where client_id=p_user and completed_at is null and cancelled_at is null) then raise exception 'Finish or cancel your current workout before changing your programme'; end if;
 name_value:=array_to_string(p_focus_areas,' & ');
 update public.programme_days set name=name_value where id=p_day;
 answer:=jsonb_build_object('status','updated','operation','rename_workout_day','workout',name_value,'day_id',p_day);
 insert into public.coach_workout_edit_receipts(user_id,request_id,operation,args,result) values(p_user,p_request,'rename_workout_day',args,answer);
 return answer;
end $$;
revoke all on function public.rename_live_workout_day(uuid,uuid,uuid,uuid,text,text[]) from public,anon,authenticated;
grant execute on function public.rename_live_workout_day(uuid,uuid,uuid,uuid,text,text[]) to service_role;
