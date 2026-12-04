-- Prevent a stale device or another tab from silently replacing a newer
-- in-progress session plan. The existing save function remains responsible
-- for canonical exercise details, ownership and prescription validation.
create function public.save_coach_session_plan(p_log uuid, p_expected jsonb, p_plan jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  w public.workout_logs;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into w from public.workout_logs
    where id = p_log and client_id = auth.uid() for update;
  if not found or w.completed_at is not null or w.cancelled_at is not null then
    raise exception 'An unfinished session is required';
  end if;
  if w.session_plan is distinct from p_expected then
    raise exception 'Your workout changed on another device. Reopen it before trying again.';
  end if;
  if p_plan is null or jsonb_typeof(p_plan) <> 'array' then
    raise exception 'Invalid session plan';
  end if;
  -- A set may have been saved by a different device since the plan was read.
  -- Keep every recorded exercise in the plan with its original identity.
  -- Previously excluded exercises remain excluded under the existing flow.
  if exists (
    select 1 from public.logged_sets s
    where s.log_id = p_log and s.client_id = auth.uid()
      and not (case when s.programme_exercise_id is not null
        then 'pe_' || s.programme_exercise_id::text else 'nm_' || s.exercise_name end
        = any(coalesce(w.excluded_exercises, '{}'::text[])))
      and not exists (
        select 1 from jsonb_array_elements(p_plan) item
        where item->>'key' = case when s.programme_exercise_id is not null
          then 'pe_' || s.programme_exercise_id::text else 'nm_' || s.exercise_name end
          and (item->>'exerciseId') is not distinct from s.exercise_id::text
          and item->>'name' = s.exercise_name
      )
  ) then
    raise exception 'Your workout has logged sets for an exercise that changed. Reopen it before trying again.';
  end if;
  -- Working set numbers exclude earlier warm-ups, just as they do in the app.
  -- Only check reductions: previously logged extra sets must not stop unrelated edits.
  if exists (
    select 1
    from jsonb_array_elements(p_plan) item
    join public.logged_sets s on s.log_id = p_log and s.client_id = auth.uid()
      and item->>'key' = case when s.programme_exercise_id is not null
        then 'pe_' || s.programme_exercise_id::text else 'nm_' || s.exercise_name end
    where s.completed and s.set_type <> 'warmup'
      and not (item->>'key' = any(coalesce(w.excluded_exercises, '{}'::text[])))
      and (item#>>'{scheme,sets}')::integer < coalesce(
        (select (prior#>>'{scheme,sets}')::integer
           from jsonb_array_elements(coalesce(w.session_plan, '[]'::jsonb)) prior
           where prior->>'key' = item->>'key' limit 1),
        (select pe.target_sets from public.programme_exercises pe
           where pe.id = s.programme_exercise_id and pe.client_id = auth.uid()), 3)
      and (item#>>'{scheme,sets}')::integer < s.set_number - (
        select count(distinct warmup.set_number) from public.logged_sets warmup
        where warmup.log_id = s.log_id and warmup.client_id = auth.uid()
          and warmup.programme_exercise_id is not distinct from s.programme_exercise_id
          and warmup.exercise_name = s.exercise_name
          and warmup.set_type = 'warmup' and warmup.set_number < s.set_number
      )
  ) then
    raise exception 'The set target cannot be lower than the sets already logged.';
  end if;
  return public.save_workout_session_plan(p_log, p_plan);
end;
$$;
revoke all on function public.save_coach_session_plan(uuid,jsonb,jsonb) from public, anon;
grant execute on function public.save_coach_session_plan(uuid,jsonb,jsonb) to authenticated;
