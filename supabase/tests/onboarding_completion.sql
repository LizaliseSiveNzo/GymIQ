-- Run in an isolated Postgres instance with the migration installed.
-- The fixture uses the actual trigger function but no customer records.
begin;
create temporary table onboarding_example (
  dob date, onboarded_at timestamptz, disclaimer_version text, disclaimer_accepted_at timestamptz
);
create trigger verify_completion before insert or update on onboarding_example
for each row execute function public.validate_onboarding_completion();

do $$
declare
  today date := (statement_timestamp() at time zone 'Africa/Johannesburg')::date;
  cutoff date := (today - interval '18 years')::date;
  bad_date date;
begin
  insert into onboarding_example default values;
  foreach bad_date in array array[cutoff+1, today+1, date '1900-12-31'] loop
    begin
      update onboarding_example set dob=bad_date;
      raise exception 'Invalid date accepted';
    exception when check_violation then null;
    end;
  end loop;
  begin
    update onboarding_example set onboarded_at=now();
    raise exception 'Setup was skipped';
  exception when check_violation then null;
  end;
  update onboarding_example set dob=cutoff;
  begin
    update onboarding_example set onboarded_at=now(), disclaimer_version='old', disclaimer_accepted_at=now();
    raise exception 'An outdated disclaimer was accepted';
  exception when check_violation then null;
  end;
  update onboarding_example set onboarded_at=now(), disclaimer_version='2026-10-v2',
    disclaimer_accepted_at='2000-01-01';
  if not exists (select 1 from onboarding_example where dob=cutoff
      and disclaimer_accepted_at=statement_timestamp() and onboarded_at=statement_timestamp()) then
    raise exception 'Server did not stamp completion';
  end if;
  begin
    update onboarding_example set disclaimer_accepted_at=null;
    raise exception 'Incomplete profile retained completion';
  exception when check_violation then null;
  end;
end;
$$;
rollback;
