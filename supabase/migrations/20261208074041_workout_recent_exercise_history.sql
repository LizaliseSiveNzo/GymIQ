-- Only the two latest completed sessions are needed for the active exercise's
-- defaults and progression coach. Full-history PRs are loaded separately.
create index if not exists logged_sets_client_exercise_recent_idx
 on public.logged_sets(client_id,exercise_id,log_id) where exercise_id is not null;

create function public.recent_exercise_progress(p_exercise_id uuid,p_name text)
returns setof jsonb language sql stable security invoker set search_path='' as $$
 with eligible as (
  select s.*,w.completed_at from public.logged_sets s
  join public.workout_logs w on w.id=s.log_id
  where auth.uid() is not null and s.client_id=auth.uid() and w.client_id=auth.uid()
   and w.completed_at is not null and w.cancelled_at is null
   and s.completed is true and s.set_type<>'warmup'
   and (coalesce(s.reps,0)>0 or coalesce(s.reps_left,0)>0)
   and not ((case when s.programme_exercise_id is not null then 'pe_'||s.programme_exercise_id::text else 'nm_'||s.exercise_name end)=any(w.excluded_exercises))
   and ((p_exercise_id is not null and s.exercise_id=p_exercise_id) or
        (p_exercise_id is null and s.exercise_id is null and length(btrim(coalesce(p_name,''))) between 1 and 200 and lower(btrim(s.exercise_name))=lower(btrim(p_name))))
 ), recent as (
  select log_id,max(completed_at) as completed_at from eligible group by log_id order by completed_at desc,log_id desc limit 2
 )
 select to_jsonb(e) from eligible e join recent r on r.log_id=e.log_id
 order by e.completed_at desc,e.created_at desc,e.id desc;
$$;
revoke all on function public.recent_exercise_progress(uuid,text) from public,anon;
grant execute on function public.recent_exercise_progress(uuid,text) to authenticated;
