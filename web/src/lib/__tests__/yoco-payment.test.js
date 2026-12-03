import {describe,it,expect} from 'vitest';
import {matchesCheckout} from '../../../../supabase/functions/_shared/yoco-payment.ts';
describe('Yoco payment confirmation',()=>{
 for(const amount of [10000,30000,60000,120000])it(`accepts a matching confirmed ${amount} cent checkout`,()=>{
  expect(matchesCheckout({id:'pay-test',status:'succeeded',amount,currency:'ZAR',mode:'live'},{amount,currency:'ZAR',mode:'live'})).toBe(true);
 });
 it('rejects unmatched, unsuccessful and invalid payments',()=>{
  const payment={id:'pay-test',status:'succeeded',amount:30000,currency:'ZAR',mode:'live'};
  const checkout={amount:30000,currency:'ZAR',mode:'live'};
  expect(matchesCheckout(payment,null)).toBe(false);
  for(const change of [{amount:10000},{amount:'30000'},{currency:'USD'},{mode:'test'},{status:'failed'},{id:''}])expect(matchesCheckout({...payment,...change},checkout)).toBe(false);
  expect(matchesCheckout(payment,{...checkout,amount:10000})).toBe(false);
 });
});
