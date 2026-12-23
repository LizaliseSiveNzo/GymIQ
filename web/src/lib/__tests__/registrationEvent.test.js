import {describe,it,expect,vi} from 'vitest';
import {registrationEvent} from '../../../../supabase/functions/_shared/registrationEvent.js';
import {adClick,reportConfirmedSignup} from '../adConsent.js';

const at = Date.parse('2026-12-22T11:10:00Z');
const user = {created_at:new Date(at+100).toISOString(),email_confirmed_at:new Date(at+200).toISOString(),id:'private',email:'private'};
const body = {at,consent:'ad-measurement-v1',click:'Example_Click-123',food:'private'};
function event(input=body,account=user,now=at+300) {
  return registrationEvent(input,account,'Browser','random-id',now);
}

describe('optional registration measurement',()=>{
  it('only accepts well formed click identifiers',()=>{
    expect(adClick('?fbclid=Example_Click-123')).toBe(body.click);
    expect(adClick('?fbclid=person@example.com')).toBeNull();
    expect(adClick('?ref=meta_demo')).toBeNull();
  });
  it('stays off on the default build',async()=>{
    const invoke=vi.fn();
    await reportConfirmedSignup(user,{functions:{invoke}});
    expect(invoke).not.toHaveBeenCalled();
  });
  it('sends a fixed event without arbitrary profile or request data',()=>{
    expect(event()).toEqual({event_name:'CompleteRegistration',event_id:'random-id',
      event_time:Math.floor(at/1000),event_source_url:'https://www.gym-iq.co.za/',
      action_source:'website',user_data:{client_user_agent:'Browser',fbc:'fb.1.'+at+'.'+body.click}});
  });
  it('rejects missing consent, unconfirmed users, existing accounts and expired clicks',()=>{
    expect(event({...body,consent:null})).toBeNull();
    expect(event(body,{...user,email_confirmed_at:null})).toBeNull();
    expect(event({...body,at:at+101})).toBeNull();
    expect(event(body,user,at+86400001)).toBeNull();
    expect(event({...body,click:'bad@id'})).toBeNull();
  });
});
