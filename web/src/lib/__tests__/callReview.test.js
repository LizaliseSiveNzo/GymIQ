import {it,expect,vi} from 'vitest';
import {ownerReview} from '../../../../supabase/functions/_shared/liveReview.js';
import {traceEvent,lookupNote,reviewPayload} from '../callReview.js';

it('keeps only the selected diagnostic fields and merges caption fragments',()=>{
 const r={mode:'focused',user:'secret',start:10,trace:{lease:'lease',events:[],size:0}};
 traceEvent(r,'user','Hello',20);traceEvent(r,'user',' coach',30);
 traceEvent(r,'lookup',lookupNote('read_records',{area:'training',query:'squat',token:'secret'},
  {selected_history:[{exercise:'Squat',id:'secret'}],programme:{days:[]}},210),50);
 const body=reviewPayload(r);
 expect(body.review.events).toHaveLength(2);
 expect(body.review.events[0]).toEqual({kind:'user',text:'Hello coach',ms:10});
 expect(JSON.stringify(body)).not.toContain('secret');
 expect(JSON.parse(body.review.events[1].text).matches).toEqual(['Squat']);
 for(let i=0;i<80;i++)traceEvent(r,'coach','a'.repeat(8000));
 expect(r.trace.truncated).toBe(true);
});

it('limits review writes to an authorised pilot with explicit consent and an issued lease',async()=>{
 const db={from:vi.fn()},user={id:'mock'};
 const body={action:'save_review',live_pilot_version:1,lease_id:crypto.randomUUID(),review:{mode:'focused',events:[{ms:0,kind:'user',text:'test',other:'omit'}]}};
 const run=()=>ownerReview(db,user,body,(_,status=200)=>status);
 expect(await run()).toBe(403);
 const spy=vi.spyOn(crypto.subtle,'digest').mockResolvedValue(Uint8Array.from('c7f929b365b871fb686eace606de1b49e978f8ee8854c73b3cba42b3ca025113'.match(/../g),v=>parseInt(v,16)).buffer);
 try{
  let lease=null;
  db.from.mockImplementation(table=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:table==='live_coach_leases'?lease:{enabled:true}}),upsert:db.save,delete:db.remove}));
  db.save=vi.fn(async()=>({error:null}));
  db.remove=vi.fn(()=>({eq:vi.fn(async()=>({error:null}))}));
  expect(await run()).toBe(403);
  body.consent='one-call-review-v1';
  expect(await run()).toBe(403);
  lease={created_at:new Date().toISOString(),expires_at:new Date(Date.now()+300000).toISOString()};
  expect(await run()).toBe(200);
  expect(db.save.mock.calls[0][0].review.events[0].other).toBeUndefined();
  body.action='delete_review';expect(await run()).toBe(200);
  expect(db.remove).toHaveBeenCalledOnce();
 }finally{spy.mockRestore();}
});
