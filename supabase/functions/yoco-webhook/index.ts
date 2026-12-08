import { admin, json } from '../_shared/launch.ts';
import { verifyYocoSignature } from '../_shared/yoco-signature.ts';
import { matchesCheckout } from '../_shared/yoco-payment.ts';
import { refundNotice } from '../_shared/yoco-reconciliation.js';
// Public endpoint: verifies Yoco's HMAC over the exact raw body before accessing data.
Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const secret = Deno.env.get('YOCO_WEBHOOK_SECRET');
  if (!secret) return json({ error: 'Webhook is not configured.' }, 503);
  const raw = await req.text();
  if (!(await verifyYocoSignature(raw, req.headers, secret))) return json({ error: 'Invalid signature.' }, 401);
  try {
    const event = JSON.parse(raw);
    if (event.type === 'refund.succeeded' || event.type === 'refund.failed') {
      const checkoutId = event.payload?.metadata?.checkoutId;
      if (typeof checkoutId !== 'string' || !checkoutId || checkoutId.length > 200) return json({error:'Unexpected refund.'},400);
      const db = admin();
      const {data:checkout,error:lookupError} = await db.from('membership_payments').select('checkout_id,amount,currency,mode').eq('checkout_id',checkoutId).maybeSingle();
      if (lookupError) return json({error:'Refund review is pending. Retry delivery.'},500);
      if (!checkout) return json({received:true}); // Another integration's checkout.
      const notice = refundNotice(event,checkout);
      if (!notice) return json({error:'Unexpected refund.'},400);
      const {error} = await db.from('yoco_refund_events').upsert(notice,{onConflict:'event_id',ignoreDuplicates:true});
      if (error) return json({error:'Refund review is pending. Retry delivery.'},500);
      return json({received:true});
    }
    if (event.type !== 'payment.succeeded') return json({ received: true });
    const payment = event.payload;
    const checkoutId = payment?.metadata?.checkoutId;
    if (typeof checkoutId !== 'string' || !checkoutId || checkoutId.length > 200) return json({ error: 'Unexpected payment.' }, 400);
    const db = admin();
    const { data: checkout, error: lookupError } = await db.from('membership_payments')
      .select('amount,currency,mode').eq('checkout_id', checkoutId).maybeSingle();
    // The provider may send the event before checkout creation has finished saving.
    if (lookupError || !checkout) return json({ error: 'Payment confirmation is pending. Retry delivery.' }, 500);
    if (!matchesCheckout(payment, checkout)) return json({ error: 'Unexpected payment.' }, 400);
    const { error } = await db.rpc('confirm_yoco_payment', {
      p_checkout: checkoutId, p_payment: payment.id, p_mode: payment.mode,
    });
    if (error) return json({ error: 'Payment confirmation is pending. Retry delivery.' }, 500);
    return json({ received: true });
  } catch { return json({ error: 'Invalid webhook.' }, 400); }
});
