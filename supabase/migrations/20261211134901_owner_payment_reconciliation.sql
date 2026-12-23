-- Service-only: the caller must freshly verify the checkout with Yoco first.
-- Lock and audit in the same transaction as the existing idempotent grant.
create function public.owner_reconcile_yoco_payment(p_actor uuid, p_checkout text, p_payment text, p_mode text)
returns text language plpgsql security invoker set search_path='' as $$
declare payment public.membership_payments;
begin
 if p_actor is null or not exists(select 1 from public.owner_dashboard_access where user_id=p_actor and enabled) then
  raise exception 'Owner access required' using errcode='42501';
 end if;
 if p_payment is null or length(p_payment) not between 1 and 200 then raise exception 'Invalid payment'; end if;
 select * into payment from public.membership_payments where checkout_id=p_checkout for update;
 if not found or payment.mode <> p_mode or p_mode <> 'live' then raise exception 'Invalid checkout'; end if;
 if payment.paid_at is not null then
  if payment.payment_id is distinct from p_payment then raise exception 'Payment mismatch'; end if;
  return 'already_recorded';
 end if;
 if exists(select 1 from public.yoco_refund_events where checkout_id=p_checkout and event_type='refund.succeeded') then
  raise exception 'Refund requires manual review';
 end if;
 perform public.confirm_yoco_payment(p_checkout,p_payment,p_mode);
 insert into public.payment_review_notes(checkout_id,actor_id,note)
 values(p_checkout,p_actor,'Owner reconciled a completed Yoco payment after checking refund status in Yoco. Payment: ' || p_payment);
 return 'reconciled';
end $$;
revoke all on function public.owner_reconcile_yoco_payment(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.owner_reconcile_yoco_payment(uuid,text,text,text) to service_role;
