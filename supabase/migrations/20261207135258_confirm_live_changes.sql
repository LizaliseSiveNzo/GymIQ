-- A draft created by Live mode must be explicitly confirmed for every kind,
-- including clients installed before the confirmation UI was added.
create or replace function public.guard_live_workout_review() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.status='draft' and new.status='applied'
    and exists(select 1 from public.coach_turns where id=old.turn_id and user_id=old.user_id and prompt='[voice]')
    and current_setting('gymiq.confirmed_live_workout',true) is distinct from old.id::text then
  raise exception 'Please review this change before applying it';
 end if;
 return new;
end $$;

create function public.confirm_live_action(p_id uuid,p_discard boolean default false) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_id is null or auth.uid() is null then raise exception 'Sign in to review this change'; end if;
 perform set_config('gymiq.confirmed_live_workout',p_id::text,true);
 result:=public.apply_coach_action(p_id,p_discard);
 perform set_config('gymiq.confirmed_live_workout','',true);
 return result;
end $$;
revoke all on function public.confirm_live_action(uuid,boolean) from public,anon;
grant execute on function public.confirm_live_action(uuid,boolean) to authenticated;
