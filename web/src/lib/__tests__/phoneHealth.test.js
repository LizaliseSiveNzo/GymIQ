import {expect,it} from 'vitest';
import {healthValues,makeConnection,openReply,intentFor} from '../phoneHealth.js';

const now=Date.parse('2026-12-15T12:15:00Z');
const rows=[108,0,null,1,999,4100,10234];
const payload=[1,now,'2026-12-15',rows,null,null];
it('preserves missing days, zero and the phone calendar across time zones',()=>{
  const result=healthValues(payload);
  expect(result.dates[0]).toBe('2026-12-09');
  expect(result.series).toEqual([rows,null,null]);
  expect(healthValues([1,now,'2026-12-16',null,[60,90,null,0,430,480,500],null]).day).toBe('2026-12-16');
});
it('rejects unknown formats, dates, partial and malformed values',()=>{
  for(const sample of [null,[],[2,...payload.slice(1)],[...payload,{}],[1,now,'2026-12-44',rows,null,null],
    [1,now,'2026-12-15',null,null,null],[1,now,'2026-12-15',[1],null,null],
    [1,now,'2026-12-15',null,null,rows],[1,now,'2026-12-15',[1,2,3,4,5,6,-1],null,null]]){
    expect(healthValues(sample)).toBeNull();
  }
});
it('opens only fresh replies under the local non-exportable key',async()=>{
  const req=await makeConnection();
  req.created=now-5000;
  expect(req.key.extractable).toBe(false);
  expect(intentFor(req)).toContain('package=za.co.gymiq.health.test;');
  const pub=await crypto.subtle.importKey('spki',Buffer.from(req.spki,'base64url'),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
  const raw=await crypto.subtle.encrypt({name:'RSA-OAEP'},pub,new TextEncoder().encode(JSON.stringify(payload)));
  const reply=req.id+'.'+Buffer.from(raw).toString('base64url');
  expect((await openReply(req,reply,now)).data.series[0]).toEqual(rows);
  await expect(openReply(req,reply,now+300000)).rejects.toThrow();
  await expect(openReply({...req,id:'other'},reply,now)).rejects.toThrow();
  await expect(openReply(req,reply.slice(0,-2)+'!!',now)).rejects.toThrow();
},20000);
