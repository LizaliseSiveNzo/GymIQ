-- Draft profiles may omit DOB. A completed profile must include both checks.
-- Run only on relevant writes so existing accounts can still edit other fields.
create function public.validate_onboarding_completion()
returns trigger
language plpgsql security invoker
set search_path = ''
as $$
declare
  today date := (statement_timestamp() at time zone 'Africa/Johannesburg')::date;
begin
  if new.dob < date '1901-01-01' then
    raise exception 'Enter a valid date of birth from 1901 onwards.' using errcode = '23514';
  elsif new.dob > today then
    raise exception 'Your date of birth cannot be in the future.' using errcode = '23514';
  elsif new.dob > (today - interval '18 years')::date then
    raise exception 'You must be at least 18 years old to use GymIQ.' using errcode = '23514';
  end if;

  if new.onboarded_at is not null then
    if new.dob is null then
      raise exception 'Enter your date of birth to continue.' using errcode = '23514';
    end if;
    if new.disclaimer_version is distinct from '2026-10-v2' or new.disclaimer_accepted_at is null then
      raise exception 'Read and accept the current training disclaimer to continue.' using errcode = '23514';
    end if;
    if tg_op = 'INSERT' or old.onboarded_at is null then
      new.onboarded_at := statement_timestamp();
    else
      new.onboarded_at := old.onboarded_at;
    end if;
  end if;

  if new.disclaimer_accepted_at is not null and
     (tg_op = 'INSERT' or new.disclaimer_accepted_at is distinct from old.disclaimer_accepted_at
       or new.disclaimer_version is distinct from old.disclaimer_version) then
    new.disclaimer_accepted_at := statement_timestamp();
  end if;
  return new;
end;
$$;

revoke execute on function public.validate_onboarding_completion() from public, anon, authenticated;
create trigger validate_onboarding_completion
before insert or update of dob, onboarded_at, disclaimer_version, disclaimer_accepted_at
on public.users for each row execute function public.validate_onboarding_completion();
