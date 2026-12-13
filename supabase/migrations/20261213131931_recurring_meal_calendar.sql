-- Append revisions instead of modifying history. -1 is the everyday template,
-- 0..6 are Monday..Sunday. A null plan explicitly resumes the daily template.
create table public.meal_schedule_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  starts_on date not null,
  weekday smallint not null check (weekday between -1 and 6),
  plan jsonb,
  target integer check (target between 1 and 50000),
  created_at timestamptz not null default clock_timestamp(),
  check (weekday = -1 or weekday = extract(isodow from starts_on) - 1),
  check (plan is null or (jsonb_typeof(plan) = 'array' and jsonb_array_length(plan) = 4 and octet_length(plan::text) <= 50000))
);
create index meal_schedule_lookup on public.meal_schedule_versions
  (user_id, weekday, starts_on desc, created_at desc);
alter table public.meal_schedule_versions enable row level security;
revoke all on public.meal_schedule_versions from public, anon, authenticated;
grant select, insert(user_id, starts_on, weekday, plan, target)
  on public.meal_schedule_versions to authenticated;
create policy meal_schedule_read on public.meal_schedule_versions for select to authenticated
  using (user_id = (select auth.uid()) and (select public.has_active_membership()));
create policy meal_schedule_write on public.meal_schedule_versions for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_active_membership())
    and starts_on >= (current_timestamp at time zone 'UTC')::date - 1);
