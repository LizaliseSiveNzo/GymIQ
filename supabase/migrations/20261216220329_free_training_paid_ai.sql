-- Free accounts have no membership row. Keep existing paid time, trials and grants intact.
create or replace function public.ensure_membership() returns public.memberships
language plpgsql security definer set search_path = '' as $$
declare result public.memberships; gift_until timestamptz;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if public.owner_has_app_access() then
    result.user_id:=auth.uid(); result.kind:='owner';
    result.expires_at:='9999-12-31T00:00:00Z'::timestamptz; result.created_at:=now();
    return result;
  end if;
  select * into result from public.memberships where user_id=auth.uid();
  if not found then
    result.user_id:=auth.uid(); result.kind:='free';
    -- Older clients require a timestamp, even when there is no paid access.
    result.expires_at:='epoch'::timestamptz;
  end if;
  select max(g.expires_at) into gift_until from public.premium_access_grants g
    join public.premium_access_codes c on c.id=g.code_id
    where g.user_id=auth.uid() and c.revoked_at is null;
  if gift_until>now() and gift_until>=result.expires_at then
    result.kind:='invite'; result.expires_at:=gift_until;
  elsif result.expires_at<=now() then result.kind:='free'; end if;
  return result;
end $$;

-- Existing owner policies still apply to every programme table.
drop policy membership_write_insert on public.workout_programmes;
drop policy membership_write_update on public.workout_programmes;
drop policy membership_write_insert on public.programme_weeks;
drop policy membership_write_update on public.programme_weeks;
drop policy membership_write_insert on public.programme_days;
drop policy membership_write_update on public.programme_days;
drop policy membership_write_insert on public.programme_exercises;
drop policy membership_write_update on public.programme_exercises;

alter policy add_own_schedule on public.training_schedules
  with check (user_id = (select auth.uid()));
alter policy edit_own_schedule on public.training_schedules
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy meal_schedule_read on public.meal_schedule_versions
  using (user_id = (select auth.uid()));
alter policy meal_schedule_write on public.meal_schedule_versions
  with check (user_id = (select auth.uid()) and starts_on >= (current_timestamp at time zone 'UTC')::date - 1);
alter policy coach_preferences_owner on public.exercise_coach_preferences
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Effort ratings still require a matching completed set.
alter policy coach_feedback_insert on public.exercise_coach_feedback with check(
 user_id=(select auth.uid()) and exists(
 select 1 from public.workout_logs w join public.logged_sets s on s.log_id=w.id
 where w.id=exercise_coach_feedback.log_id and w.client_id=(select auth.uid()) and s.client_id=(select auth.uid()) and w.cancelled_at is null
 and s.completed=true and s.set_type<>'warmup' and (s.reps>0 or s.reps_left>0)
 and (case when exercise_coach_feedback.exercise_id is not null then s.exercise_id=exercise_coach_feedback.exercise_id else lower(btrim(s.exercise_name))=lower(btrim(exercise_coach_feedback.exercise_name)) end)
 and not(case when s.programme_exercise_id is not null then 'pe_'||s.programme_exercise_id::text else 'nm_'||s.exercise_name end=any(coalesce(w.excluded_exercises,'{}')))));
alter policy coach_feedback_update on public.exercise_coach_feedback
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and exists(
 select 1 from public.workout_logs w join public.logged_sets s on s.log_id=w.id
 where w.id=exercise_coach_feedback.log_id and w.client_id=(select auth.uid()) and s.client_id=(select auth.uid()) and w.cancelled_at is null
 and s.completed=true and s.set_type<>'warmup' and (s.reps>0 or s.reps_left>0)
 and (case when exercise_coach_feedback.exercise_id is not null then s.exercise_id=exercise_coach_feedback.exercise_id else lower(btrim(s.exercise_name))=lower(btrim(exercise_coach_feedback.exercise_name)) end)
 and not(case when s.programme_exercise_id is not null then 'pe_'||s.programme_exercise_id::text else 'nm_'||s.exercise_name end=any(coalesce(w.excluded_exercises,'{}')))));

-- Keep the direct-write guard, checking day ownership instead of billing status.
create or replace function public.enforce_premium_session_start() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user='authenticated' and new.day_id is not null
     and (tg_op='INSERT' or new.day_id is distinct from old.day_id)
     and not exists(select 1 from public.programme_days where id=new.day_id and client_id=auth.uid())
  then raise exception 'Workout not found' using errcode='42501'; end if;
  return new;
end $$;

create or replace function public.open_workout(p_day uuid default null) returns public.workout_logs
language plpgsql set search_path = '' as $$
declare result public.workout_logs;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||coalesce(p_day::text,'free'),0));
  if p_day is not null and not exists(select 1 from public.programme_days where id=p_day and client_id=auth.uid())
    then raise exception 'Workout not found'; end if;
  select * into result from public.workout_logs where client_id=auth.uid() and completed_at is null and cancelled_at is null
    and ((p_day is null and note='freeform') or day_id=p_day) order by created_at desc limit 1;
  if not found then
    insert into public.workout_logs(client_id,day_id,note)
      values(auth.uid(),p_day,case when p_day is null then 'freeform' else null end) returning * into result;
  end if;
  return result;
end $$;

-- Service-only reservation, retaining the existing rate and budget limits.
create or replace function public.reserve_photo_scan(p_user uuid, p_premium boolean) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare request_id uuid; day_start timestamptz := date_trunc('day',now() at time zone 'Africa/Johannesburg') at time zone 'Africa/Johannesburg';
  month_start timestamptz := date_trunc('month',now() at time zone 'Africa/Johannesburg') at time zone 'Africa/Johannesburg';
begin
 if p_user is null or p_premium is null then raise exception 'Invalid scan request'; end if;
 if not p_premium then return jsonb_build_object('status','membership_required'); end if;
 -- One transaction lock makes the user, minute, daily and monthly checks atomic.
 perform pg_advisory_xact_lock(hashtextextended('gymiq:photo-scan:budget',0));
 if (select count(*) from public.photo_scan_log where user_id=p_user and created_at>now()-interval '1 minute') >= 10 then
  return jsonb_build_object('status','rate_limit');
 end if;
 -- Interim service-wide safeguards, not a provider billing cap. Tune as usage grows.
 if (select count(*) from public.photo_scan_provider_requests where created_at>=day_start) >= 500
    or (select count(*) from public.photo_scan_provider_requests where created_at>=month_start) >= 10000 then
  return jsonb_build_object('status','app_limit');
 end if;
 insert into public.photo_scan_provider_requests default values returning id into request_id;
 insert into public.photo_scan_log(user_id) values (p_user);
 return jsonb_build_object('status','reserved','id',request_id);
end $$;
