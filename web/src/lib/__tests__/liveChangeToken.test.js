import {describe,expect,it} from 'vitest';
import {signLiveChange,verifyLiveChange} from '../../../../supabase/functions/_shared/liveChangeToken.js';

describe('live change review tokens',()=>{
 it('binds a proposal to its owner, details and expiry',async()=>{
  const token=await signLiveChange({userId:'alice',operation:'remove',entry:'food'},'server-secret',1000);
  expect(await verifyLiveChange(token,'alice','server-secret',2000)).toMatchObject({operation:'remove',entry:'food'});
  expect(await verifyLiveChange(token,'bob','server-secret',2000)).toBeNull();
  expect(await verifyLiveChange(token,'alice','different-secret',2000)).toBeNull();
  expect(await verifyLiveChange(token,'alice','server-secret',601000)).toBeNull();
  expect(await verifyLiveChange(token+'x','alice','server-secret',2000)).toBeNull();
 });
});
