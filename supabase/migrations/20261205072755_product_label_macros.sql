-- Preserve reviewed nutrition values when editing label-based entries.
create or replace function public.log_nutrition_food(p_id uuid,p_day date,p_slot text,p_name text,p_items jsonb default null,p_kcal integer default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare total numeric:=0; i jsonb; f jsonb; grams numeric; snap jsonb:=null; uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Sign in to log food'; end if;
 if p_id is null or p_day is null or p_slot is null or p_name is null or p_day>current_date+1 or p_day<current_date-366 or p_slot not in ('breakfast','lunch','snack','dinner') or length(trim(p_name)) not between 1 and 100 then raise exception 'Check the food details'; end if;
 if p_items is not null then
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Invalid meal ingredients'; end if;
  for i in select value from jsonb_array_elements(p_items) loop
   select data into f from public.nutrition_foods where id=i->>'food_id';
   grams:=(i->>'grams')::numeric;
   if f is null or grams is null or grams::text in ('NaN','Infinity','-Infinity') or grams<1 or grams>1500 then raise exception 'Invalid food or grams'; end if;
   total:=total+(f->>'kcal')::numeric*grams/100;
  end loop;
  snap:=jsonb_build_object('items',p_items);
 else
  if p_kcal is null or p_kcal<1 or p_kcal>10000 then raise exception 'Enter 1-10,000 calories'; end if;
  total:=p_kcal;
  -- Preserve a previously reviewed label only when the calories are unchanged.
  -- A correction to calories invalidates the old macro values.
  select meal_snapshot into snap from public.calorie_transactions
   where id=p_id and user_id=uid and kind='food' and kcal=-p_kcal
     and jsonb_typeof(meal_snapshot->'product_macros')='object';
 end if;
 if total<1 or total>10000 then raise exception 'Meal is outside supported calorie range'; end if;
 insert into public.calorie_transactions(id,user_id,occurred_at,kind,kcal,label,log_day,meal_slot,meal_snapshot)
 values(p_id,uid,(p_day::text||'T12:00:00Z')::timestamptz,'food',-round(total)::int,trim(p_name),p_day,p_slot,snap)
 on conflict(id) do update set kcal=excluded.kcal,label=excluded.label,log_day=excluded.log_day,
 occurred_at=excluded.occurred_at,meal_slot=excluded.meal_slot,meal_snapshot=excluded.meal_snapshot
 where calorie_transactions.user_id=uid and calorie_transactions.kind='food';
 if not found then raise exception 'Food record unavailable'; end if;
 delete from public.nutrition_day_status where user_id=uid and day=p_day;
 return p_id;
end $$;

-- Save optional, user-reviewed label macros as grams for the consumed portion.
-- Unknown values remain JSON null. All writes retain RLS and the existing food validation.
create function public.log_nutrition_product(p_id uuid,p_day date,p_slot text,p_name text,p_kcal integer,p_macros jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare field text; value jsonb; number_value numeric; uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Sign in to log food'; end if;
 if p_macros is null or jsonb_typeof(p_macros)<>'object' or
    not (p_macros ?& array['protein','carbs','fat']) or
    (select count(*) from jsonb_object_keys(p_macros))<>3 then
  raise exception 'Check product nutrition';
 end if;
 foreach field in array array['protein','carbs','fat'] loop
  value:=p_macros->field;
  if jsonb_typeof(value) not in ('number','null') then raise exception 'Check product nutrition'; end if;
  if jsonb_typeof(value)='number' then
   number_value:=(value::text)::numeric;
   if number_value<0 or number_value>3000 then raise exception 'Check product nutrition'; end if;
  end if;
 end loop;
 perform public.log_nutrition_food(p_id,p_day,p_slot,p_name,null,p_kcal);
 update public.calorie_transactions set meal_snapshot=jsonb_build_object('product_macros',p_macros)
  where id=p_id and user_id=uid and kind='food';
 if not found then raise exception 'Food record unavailable'; end if;
 return p_id;
end $$;
revoke all on function public.log_nutrition_product(uuid,date,text,text,integer,jsonb) from public,anon;
grant execute on function public.log_nutrition_product(uuid,date,text,text,integer,jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.sync_log_entry(p_id uuid, p_kind text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); prior public.log_sync_receipts; w public.workout_logs; s public.logged_sets; result jsonb; key text; ex uuid; pe uuid;
begin
 if uid is null then raise exception 'Sign in to sync'; end if;
 if p_id is null or p_kind is null or p_payload is null or p_kind not in ('food','set') or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>16000 then raise exception 'Invalid queued entry'; end if;
 -- Serialize a mutation across tabs/devices without relying on client-side locks.
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_id::text,0));
 select * into prior from public.log_sync_receipts where user_id=uid and mutation_id=p_id;
 if found then
  if prior.kind<>p_kind or prior.payload<>p_payload then raise exception 'CONFLICT: This entry was already synced with different details'; end if;
  if p_kind='food' then select to_jsonb(t) into result from public.calorie_transactions t where t.id=p_id and t.user_id=uid;
  else select to_jsonb(t) into result from public.logged_sets t where t.id=p_id and t.client_id=uid; end if;
  return jsonb_build_object('status',case when result is null then 'removed' else 'synced' end,'record',result);
 end if;

 if p_kind='food' then
  if exists(select 1 from public.calorie_transactions where id=p_id) then raise exception 'CONFLICT: A food entry already uses this ID'; end if;
  if p_payload ? 'product_macros' and jsonb_typeof(p_payload->'product_macros') <> 'null' then
   if nullif(p_payload->'items','null'::jsonb) is not null then raise exception 'Invalid product nutrition'; end if;
   perform public.log_nutrition_product(p_id,(p_payload->>'day')::date,p_payload->>'slot',p_payload->>'name',(p_payload->>'kcal')::integer,p_payload->'product_macros');
  else
   perform public.log_nutrition_food(p_id,(p_payload->>'day')::date,p_payload->>'slot',p_payload->>'name',nullif(p_payload->'items','null'::jsonb),(p_payload->>'kcal')::integer);
  end if;
  select to_jsonb(t) into result from public.calorie_transactions t where t.id=p_id and t.user_id=uid;
 else
  select * into w from public.workout_logs where id=(p_payload->>'log_id')::uuid and client_id=uid for update;
  if not found or w.completed_at is not null or w.cancelled_at is not null then raise exception 'CONFLICT: Workout is finished, cancelled or unavailable'; end if;
  ex:=(p_payload->>'exercise_id')::uuid; pe:=(p_payload->>'programme_exercise_id')::uuid;
  key:=case when pe is not null then 'pe_'||pe::text else 'nm_'||(p_payload->>'exercise_name') end;
  if key=any(coalesce(w.excluded_exercises,'{}')) then raise exception 'CONFLICT: Exercise was removed from this session'; end if;
  if pe is not null and not exists(select 1 from public.programme_exercises where id=pe and client_id=uid and day_id=w.day_id) then raise exception 'Invalid programme exercise'; end if;
  if jsonb_typeof(w.session_plan)='array' and exists(select 1 from jsonb_array_elements(w.session_plan) item where item->>'key'=key and (item->>'exerciseId' is distinct from p_payload->>'exercise_id' or item->>'name' is distinct from p_payload->>'exercise_name')) then raise exception 'CONFLICT: This exercise was replaced on another device'; end if;
  if ex is not null and not exists(select 1 from public.exercises where id=ex and (owner_user_id is null or owner_user_id=uid)) then raise exception 'Invalid exercise'; end if;
  if p_payload->>'exercise_name' is null or p_payload->>'set_number' is null or p_payload->>'reps' is null or length(trim(p_payload->>'exercise_name')) not between 1 and 100 or (p_payload->>'set_number')::int not between 1 and 1000 or (p_payload->>'reps')::int not between 1 and 1000 or coalesce((p_payload->>'weight')::numeric,0) not between 0 and 9999.99 then raise exception 'Invalid set values'; end if;
  if p_payload->>'reps_left' is not null and ((p_payload->>'reps_left')::int not between 1 and 1000 or coalesce((p_payload->>'weight_left')::numeric,0) not between 0 and 9999.99) then raise exception 'Invalid paired set'; end if;
  if exists(select 1 from public.logged_sets where id=p_id or (log_id=w.id and client_id=uid and programme_exercise_id is not distinct from pe and exercise_name=p_payload->>'exercise_name' and set_number=(p_payload->>'set_number')::int)) then raise exception 'CONFLICT: This session set already exists; review the saved set'; end if;
  insert into public.logged_sets(id,client_id,log_id,exercise_name,exercise_id,programme_exercise_id,set_number,set_type,rir,weight,reps,weight_left,reps_left,target_rep_min,target_rep_max,target_rir,completed)
  values(p_id,uid,w.id,trim(p_payload->>'exercise_name'),ex,pe,(p_payload->>'set_number')::int,'normal',(p_payload->>'rir')::int,(p_payload->>'weight')::numeric,(p_payload->>'reps')::int,(p_payload->>'weight_left')::numeric,(p_payload->>'reps_left')::int,(p_payload->>'target_rep_min')::int,(p_payload->>'target_rep_max')::int,(p_payload->>'target_rir')::int,true) returning * into s;
  result:=to_jsonb(s);
 end if;
 insert into public.log_sync_receipts(user_id,mutation_id,kind,payload) values(uid,p_id,p_kind,p_payload);
 return jsonb_build_object('status','synced','record',result);
end $function$
;
