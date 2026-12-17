import {describe,it,expect} from 'vitest';
import {refundNotice,checkoutReview,reconciliationEligible,webhookCoverage} from '../../../../supabase/functions/_shared/yoco-reconciliation.js';

const checkout={checkout_id:'ch_123',amount:10000,currency:'ZAR',mode:'live'};
const event={id:'evt_1',type:'refund.succeeded',payload:{amount:1500,currency:'ZAR',mode:'live',status:'succeeded',metadata:{checkoutId:'ch_123'}}};
describe('Yoco reconciliation',()=>{
 it('retains only matching signed-event fields for a full or partial refund',()=>{
  expect(refundNotice(event,checkout)).toEqual({event_id:'evt_1',checkout_id:'ch_123',event_type:'refund.succeeded',amount:1500,currency:'ZAR',mode:'live'});
  expect(refundNotice({...event,type:'refund.failed',payload:{...event.payload,status:'failed'}},checkout)?.event_type).toBe('refund.failed');
 });
 it('rejects mismatched amounts, statuses, currency, mode and checkout',()=>{
  for(const payload of [{...event.payload,amount:10001},{...event.payload,amount:0},{...event.payload,currency:'USD'},{...event.payload,mode:'test'},{...event.payload,status:'failed'},{...event.payload,metadata:{checkoutId:'other'}}])expect(refundNotice({...event,payload},checkout)).toBeNull();
 });
 it('reports a matching checkout without treating it as a payout or modifying entitlement',()=>{
  const provider={id:'ch_123',amount:10000,currency:'ZAR',processingMode:'live',status:'completed',paymentId:'p_1'};
  expect(checkoutReview(provider,checkout)).toEqual({status:'completed',payment_id:'p_1'});
  expect(checkoutReview({...provider,status:'completed',paymentId:null},checkout)).toEqual({status:'unknown'});
  expect(checkoutReview({...provider,amount:30000},checkout)).toEqual({status:'mismatch'});
  expect(checkoutReview(provider,{...checkout,payment_id:'p_other'})).toEqual({status:'mismatch'});
  expect(checkoutReview({...provider,status:'created'},checkout)).toEqual({status:'created',payment_id:null});
 });
 it('checks only the live GymIQ endpoint and never returns provider secrets',()=>{
  const result=webhookCoverage([{url:'https://gym/webhook',mode:'live',events:['payment.succeeded','refund.succeeded'],secret:'private'},{url:'https://other',mode:'live',events:['refund.failed']}],'https://gym/webhook');
  expect(result).toEqual({status:'found',events:{'payment.succeeded':true,'refund.succeeded':true,'refund.failed':false}});
  expect(webhookCoverage(null,'https://gym/webhook')).toEqual({status:'unknown'});
 });
 it('only allows recovery of a matched completed live checkout after refund review',()=>{
  const provider={id:'ch_123',amount:10000,currency:'ZAR',processingMode:'live',status:'completed',paymentId:'p_1'};
  expect(reconciliationEligible(provider,checkout,true)).toBe(true);
  expect(reconciliationEligible(provider,checkout,false)).toBe(false);
  for(const changed of [{status:'processing'},{amount:1},{id:'other'},{currency:'USD'},{processingMode:'test'},{paymentId:null}])expect(reconciliationEligible({...provider,...changed},checkout,true)).toBe(false);
  expect(reconciliationEligible({...provider,processingMode:'test'},{...checkout,mode:'test'},true)).toBe(false);
  expect(reconciliationEligible(provider,{...checkout,payment_id:'other'},true)).toBe(false);
 });
});
