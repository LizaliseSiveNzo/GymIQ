import {describe,it,expect} from 'vitest';
import {paymentReturn, reviewStatus} from '../checkoutReview.js';

const free = {kind:'trial',expires_at:'2000-01-01'};
const paid = {kind:'paid',expires_at:'2090-01-01'};
describe('Premium checkout',()=>{
  it('requires a current membership check before offering a payment or retry',()=>{
    for(const payment of [null,'cancelled','failed']) {
      expect(reviewStatus(free,payment,null,false).canPay).toBe(false);
      expect(reviewStatus(free,payment,null,true).canPay).toBe(true);
    }
    expect(reviewStatus(null,null,null,true).canPay).toBe(false);
  });
  it('does not trust a return URL or unlock another purchase while waiting',()=>{
    expect(paymentReturn('success')).toBeNull();
    expect(reviewStatus(free,'processing',null,true)).toMatchObject({pending:true,active:false,canPay:false});
    expect(reviewStatus(paid,'processing',null,false).pending).toBe(true);
    expect(reviewStatus(paid,'processing',null,true).pending).toBe(false);
  });
  it('keeps existing paid access during renewal and checks for an extension',()=>{
    expect(reviewStatus(paid,'processing',paid.expires_at,true)).toMatchObject({active:true,pending:true,canPay:false});
    expect(reviewStatus(paid,'processing','2089-12-01',true).pending).toBe(false);
    expect(reviewStatus(paid,'failed',null,true).active).toBe(true);
  });
  it('never prompts an owner to pay',()=>{
    expect(reviewStatus({...paid,kind:'owner'},null,null,true).canPay).toBe(false);
  });
});
