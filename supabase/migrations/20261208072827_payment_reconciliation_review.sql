-- Signed refund notices are retained for human review; they never alter access.
create table public.yoco_refund_events (
 event_id text primary key check(length(event_id) between 1 and 200),
 checkout_id text not null references public.membership_payments(checkout_id) on delete cascade,
 event_type text not null check(event_type in ('refund.succeeded','refund.failed')),
 amount integer not null check(amount>0), currency text not null check(currency='ZAR'),
 mode text not null check(mode in ('live','test')), received_at timestamptz not null default now()
);
create index yoco_refund_events_received on public.yoco_refund_events(received_at desc);
alter table public.yoco_refund_events enable row level security;
revoke all on public.yoco_refund_events from public,anon,authenticated;
grant select,insert on public.yoco_refund_events to service_role;

-- Append-only notes document what an owner checked or did; they do not change payment or access.
create table public.payment_review_notes (
 id uuid primary key default gen_random_uuid(),
 checkout_id text not null references public.membership_payments(checkout_id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 note text not null check(length(btrim(note)) between 3 and 500),
 created_at timestamptz not null default now()
);
create index payment_review_notes_checkout on public.payment_review_notes(checkout_id,created_at desc);
alter table public.payment_review_notes enable row level security;
revoke all on public.payment_review_notes from public,anon,authenticated;
grant select,insert on public.payment_review_notes to service_role;

create function public.owner_payment_review(p_actor uuid,p_checkout text default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or not exists(select 1 from public.owner_dashboard_access where user_id=p_actor and enabled) then raise exception 'Owner access required' using errcode='42501'; end if;
 if p_checkout is not null and (length(p_checkout)>200 or length(p_checkout)<1) then raise exception 'Invalid checkout'; end if;
 return jsonb_build_object(
  'pending_count',(select count(*) from public.membership_payments where mode='live' and paid_at is null),
  'pending',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
   select p.checkout_id,p.amount,p.currency,p.mode,p.created_at,p.paid_at,u.name,u.email
   from public.membership_payments p left join public.users u on u.id=p.user_id
   where p.mode='live' and p.paid_at is null order by p.created_at desc limit 100) x),'[]'::jsonb),
  'refunds',coalesce((select jsonb_agg(to_jsonb(x) order by x.received_at desc) from (
   select e.event_id,e.checkout_id,e.event_type,e.amount,e.currency,e.mode,e.received_at,u.name,u.email
   from public.yoco_refund_events e join public.membership_payments p on p.checkout_id=e.checkout_id
   left join public.users u on u.id=p.user_id order by e.received_at desc limit 100) x),'[]'::jsonb),
  'selected',(select jsonb_build_object('checkout_id',p.checkout_id,'amount',p.amount,'currency',p.currency,'mode',p.mode,'created_at',p.created_at,'paid_at',p.paid_at,'payment_id',p.payment_id,'name',u.name,'email',u.email) from public.membership_payments p left join public.users u on u.id=p.user_id where p.checkout_id=p_checkout),
  'notes',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select note,created_at from public.payment_review_notes where checkout_id=p_checkout order by created_at desc limit 100) x),'[]'::jsonb)
 );
end $$;
revoke all on function public.owner_payment_review(uuid,text) from public,anon,authenticated;
grant execute on function public.owner_payment_review(uuid,text) to service_role;

create function public.owner_note_payment_review(p_actor uuid,p_checkout text,p_note text) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or not exists(select 1 from public.owner_dashboard_access where user_id=p_actor and enabled) then raise exception 'Owner access required' using errcode='42501'; end if;
 if p_checkout is null or length(p_checkout) not between 1 and 200 or p_note is null or length(btrim(p_note)) not between 3 and 500 then raise exception 'Invalid review note'; end if;
 if not exists(select 1 from public.membership_payments where checkout_id=p_checkout) then raise exception 'Checkout not found'; end if;
 insert into public.payment_review_notes(checkout_id,actor_id,note) values(p_checkout,p_actor,btrim(p_note));
end $$;
revoke all on function public.owner_note_payment_review(uuid,text,text) from public,anon,authenticated;
grant execute on function public.owner_note_payment_review(uuid,text,text) to service_role;
