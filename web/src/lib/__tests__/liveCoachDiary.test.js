import {describe,it,expect} from 'vitest';
import {executeLiveDiary} from '../../../../supabase/functions/_shared/liveCoachDiary.js';

const id='f2b74c2c-0dc0-49db-80cc-0649da412341',other='b1f1b1b1-1111-4111-8111-111111111111';
const food={id,user_id:'owner',kind:'food',label:'Eggs',meal_slot:'breakfast',log_day:'2026-12-03',occurred_at:'2026-12-03T08:00:00Z',kcal:-150};
function fixture({rows=[food],removed=[{id}],resetError=null}={}){
 const calls=[];
 const db={rpc:async(name,args)=>{calls.push({name,args});return {data:rows,error:null};},from:table=>{
  const filters=[];const q={delete(){calls.push({table,filters});return q;},eq(key,value){filters.push([key,value]);return q;},is(key,value){filters.push([key,value]);return q;},select:async()=>({data:removed,error:null}),then(resolve){return Promise.resolve({error:resetError}).then(resolve);}};return q;
 }};
 return {db,calls};
}
const run=(f,name,args)=>executeLiveDiary({db:f.db,userId:'owner',name,args,offset:-120,today:'2026-12-03'});

describe('Live coach food diary boundary',()=>{
 it('only exposes the authenticated user’s food entries',async()=>{
  const f=fixture({rows:[food,{...food,id:other,user_id:'another-user'}]});
  const result=await run(f,'get_food_diary',{day:'2026-12-03'});
  expect(result.body.entries).toEqual([{entry_id:id,name:'Eggs',slot:'breakfast',kcal:150}]);
  expect(f.calls[0]).toEqual({name:'nutrition_food_entries',args:{p_day:'2026-12-03',p_offset:-120}});
 });
 it('never deletes another user’s entry or an unspecified entry',async()=>{
  const f=fixture({rows:[{...food,id:other,user_id:'another-user'}]});
  expect((await run(f,'remove_logged_food',{day:'2026-12-03',entry_id:other})).body.status).toBe('not_found');
  expect((await run(f,'remove_logged_food',{day:'2026-12-03',entry_id:'all'})).status).toBe(400);
  expect(f.calls.filter(c=>c.table)).toHaveLength(0);
 });
 it('prepares an exact food review without deleting it',async()=>{
  const f=fixture();const result=await run(f,'prepare_remove_logged_food',{day:'2026-12-03',entry_id:id});
  expect(result.body).toMatchObject({status:'ready',entry:{name:'Eggs',kcal:150}});expect(result.snapshot.id).toBe(id);
  expect(f.calls.filter(c=>c.table)).toHaveLength(0);
 });
 it('does not remove a food that changed after review',async()=>{
  const f=fixture();const result=await executeLiveDiary({db:f.db,userId:'owner',name:'remove_logged_food',args:{day:'2026-12-03',entry_id:id},offset:-120,today:'2026-12-03',expected:{id,label:'Earlier name',log_day:'2026-12-03',meal_slot:'breakfast',occurred_at:'2026-12-03T08:00:00Z',kcal:-150}});
  expect(result.status).toBe(409);expect(f.calls.filter(c=>c.table)).toHaveLength(0);
 });
 it('removes one unchanged owned entry and resets the day status',async()=>{
  const f=fixture();const result=await run(f,'remove_logged_food',{day:'2026-12-03',entry_id:id});
  expect(result.body.status).toBe('removed');expect(result.body.day_status_reset).toBe(true);
  expect(f.calls[1].filters).toEqual(expect.arrayContaining([['user_id','owner'],['kind','food'],['id',id],['label','Eggs'],['kcal',-150],['log_day','2026-12-03']]));
  expect(f.calls[2].filters).toEqual([['user_id','owner'],['day','2026-12-03']]);
 });
 it('does not claim removal or reset the day when the entry changed',async()=>{
  const f=fixture({removed:[]});const result=await run(f,'remove_logged_food',{day:'2026-12-03',entry_id:id});
  expect(result.body.status).toBe('not_found');expect(f.calls.filter(c=>c.table==='nutrition_day_status')).toHaveLength(0);
 });
 it('reports a status-reset failure without retrying a completed removal',async()=>{
  const f=fixture({resetError:{message:'unavailable'}});const result=await run(f,'remove_logged_food',{day:'2026-12-03',entry_id:id});
  expect(result.body.status).toBe('removed');expect(result.body.day_status_reset).toBe(false);expect(result.body.message).toMatch(/removed/);
 });
});

