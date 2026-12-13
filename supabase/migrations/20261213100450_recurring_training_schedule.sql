-- Each change starts a new repeating Monday-Sunday pattern. No workout log is
-- created or changed by a plan. Resolve a date using the latest applicable row.
create table public.training_schedules (
  user_id uuid not null references public.users(id) on delete cascade,
  programme_id uuid not null references public.workout_programmes(id) on delete cascade,
  starts_on date not null,
  slots text[] not null check (
    array_ndims(slots) = 1 and cardinality(slots) = 7 and array_lower(slots,1) = 1
    and array_position(slots,null) is null
  ),
  primary key(user_id, programme_id, starts_on)
);
create index training_schedules_programme_idx on public.training_schedules(programme_id);
alter table public.training_schedules enable row level security;
revoke all on public.training_schedules from public, anon, authenticated;
grant select, insert, update on public.training_schedules to authenticated;
create policy read_own_schedule on public.training_schedules for select to authenticated
  using (user_id = (select auth.uid()));
create policy add_own_schedule on public.training_schedules for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_active_membership()));
create policy edit_own_schedule on public.training_schedules for update to authenticated
  using (user_id = (select auth.uid()) and (select public.has_active_membership()))
  with check (user_id = (select auth.uid()) and (select public.has_active_membership()));

create function public.check_training_schedule() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.user_id,new.programme_id,new.starts_on)
      is distinct from (old.user_id,old.programme_id,old.starts_on) then
    raise exception 'Schedule identity cannot change';
  end if;
  -- Allow for the device's local day and the following Monday.
  if new.starts_on not between current_date-1 and current_date+8
     or (new.starts_on > current_date+1 and extract(isodow from new.starts_on) <> 1)
     or not exists (
       select from public.workout_programmes p where p.id=new.programme_id
       and p.client_id=new.user_id and p.is_active
     ) then raise exception 'Invalid schedule date or programme'; end if;

  -- Empty means flexible. A programme day has a single weekly completion state.
  if exists (
    select slot from unnest(new.slots) slot
    left join public.programme_days d on d.programme_id=new.programme_id
      and d.client_id=new.user_id and d.id::text=slot
    where slot not in ('','rest')
    group by slot having count(d.id) <> 1 or count(*) <> 1
  ) then raise exception 'Choose each programme workout at most once'; end if;
  return new;
end;
$$;
revoke execute on function public.check_training_schedule() from public, anon, authenticated;
create trigger validate_training_schedule before insert or update on public.training_schedules
  for each row execute function public.check_training_schedule();
