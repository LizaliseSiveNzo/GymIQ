import {afterEach,expect,it,vi} from 'vitest';
import {entryStep} from '../acquisition.js';
import {recordMilestone} from '../conversionMilestones.js';

afterEach(()=>vi.unstubAllGlobals());

it('measures a sequence in the same tab-day with no referral or visitor identifier',()=>{
  const map=new Map();
  const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  const step=(name,path='/login',day='today')=>entryStep(name,path,storage,day);
  expect(step('register')).toBeUndefined();
  expect(step('landing','/start/premium')).toBe('premium_landing');
  expect(step('landing','/start/free')).toBe('premium_landing');
  expect(step('google')).toBeUndefined();
  expect(step('cta')).toBe('premium_cta');
  expect(step('register')).toBe('premium_register');
  expect(step('google')).toBe('premium_attempt');
  expect(step('submit')).toBe('premium_attempt');
  expect(step('submit','/login','tomorrow')).toBeUndefined();
});

it('deduplicates across rerenders and never sends payment details',async()=>{
  const upsert=vi.fn().mockResolvedValue({error:null});
  const client={from:()=>({upsert})};
  await Promise.all([recordMilestone(client,'one','view'),recordMilestone(client,'one','view')]);
  expect(upsert).toHaveBeenCalledTimes(1);
  expect(upsert.mock.calls[0][0]).toEqual({user_id:'one',step:'view'});
  await recordMilestone(client,'two','view');
  expect(upsert).toHaveBeenCalledTimes(2);
  vi.stubGlobal('navigator',{globalPrivacyControl:true});
  await recordMilestone(client,'two','pay');
  expect(upsert).toHaveBeenCalledTimes(2);
});

it('does not block checkout on broken analytics',async()=>{
  const upsert=vi.fn().mockRejectedValue(Error('offline'));
  await recordMilestone({from:()=>({upsert})},'three','pay');
  await recordMilestone({from:()=>({upsert})},'three','pay');
  expect(upsert).toHaveBeenCalledTimes(2);
});
