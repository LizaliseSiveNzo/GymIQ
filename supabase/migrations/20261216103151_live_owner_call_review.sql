-- Explicit owner test only. Keep at most one saved trace per account.
create table public.live_owner_call_review (
  user_id uuid primary key references auth.users(id) on delete cascade,
  lease_id uuid not null references public.live_coach_leases(id) on delete cascade,
  saved_at timestamptz not null default now(),
  review jsonb not null check (jsonb_typeof(review)='object' and octet_length(review::text)<=350000)
);
alter table public.live_owner_call_review enable row level security;
revoke all on public.live_owner_call_review from public, anon, authenticated;
grant select,insert,update,delete on public.live_owner_call_review to service_role;
create index live_owner_call_review_lease on public.live_owner_call_review(lease_id);
