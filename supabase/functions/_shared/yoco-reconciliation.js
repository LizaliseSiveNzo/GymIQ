const bounded=value=>typeof value==='string'&&value.length>0&&value.length<=200;
// Caller must verify the raw Yoco webhook signature first.
export function refundNotice(event,checkout){
 const p=event?.payload;
 if(!['refund.succeeded','refund.failed'].includes(event?.type)||!bounded(event.id)||!bounded(p?.metadata?.checkoutId))return null;
 if(!checkout||p.metadata.checkoutId!==checkout.checkout_id||p.mode!==checkout.mode||p.currency!=='ZAR'||p.currency!==checkout.currency||!Number.isSafeInteger(p.amount)||p.amount<=0||p.amount>checkout.amount)return null;
 if(p.status!==(event.type==='refund.succeeded'?'succeeded':'failed'))return null;
 return {event_id:event.id,checkout_id:checkout.checkout_id,event_type:event.type,amount:p.amount,currency:p.currency,mode:p.mode};
}
export function checkoutReview(provider,local){
 if(!provider||!local||provider.id!==local.checkout_id||provider.amount!==local.amount||provider.currency!==local.currency||provider.processingMode!==local.mode)return {status:'mismatch'};
 if(!['created','started','processing','completed','expired'].includes(provider.status))return {status:'unknown'};
 if(provider.status==='completed'&&(!bounded(provider.paymentId)))return {status:'unknown'};
 if(provider.status==='completed'&&local.payment_id&&local.payment_id!==provider.paymentId)return {status:'mismatch'};
 return {status:provider.status,payment_id:provider.status==='completed'?provider.paymentId:null};
}
export function reconciliationEligible(provider,local,refundChecked){
 const review=checkoutReview(provider,local);
 return refundChecked===true&&local?.mode==='live'&&review.status==='completed'&&!!review.payment_id;
}
export function webhookCoverage(subscriptions,webhookUrl){
 if(!Array.isArray(subscriptions))return {status:'unknown'};
 const selected=subscriptions.filter(s=>s?.url===webhookUrl&&s.mode==='live');
 const events=['payment.succeeded','refund.succeeded','refund.failed'];
 return {status:selected.length?'found':'missing',events:Object.fromEntries(events.map(event=>[event,selected.some(s=>Array.isArray(s.events)&&s.events.includes(event))]))};
}
