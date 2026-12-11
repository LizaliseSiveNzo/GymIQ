import {describe,it,expect,vi} from 'vitest';
import {recoverQueuedWorkoutSet} from '../logQueueCore.js';
import {savedWorkoutSeconds,loadSetRecovery} from '../recoverWorkoutSet.js';

const entry={id:'set-1',userId:'user-1',kind:'set',payload:{log_id:'workout-1',exercise_name:'Squat',set_number:2,reps:8,weight:40},status:'conflict'};
function memory(){let rows=[structuredClone(entry)];return {list:async()=>rows,claim:async(id,user,token)=>{const e=rows.find(r=>r.id===id&&r.userId===user);if(!e)return null;return e;},finish:async(id,user,token,changes)=>{if(!changes)rows=rows.filter(r=>r.id!==id||r.userId!==user);}};}

describe('late workout set recovery',()=>{
 it('keeps the queued set when the response is lost or confirms a different or removed record',async()=>{
  for(const send of [async()=>{throw Error('network lost');},async()=>({status:'removed',record:null}),async()=>({status:'synced',record:{id:'other'}})]){
   const store=memory();await expect(recoverQueuedWorkoutSet({entry,userId:'user-1',duration:300,store,send})).rejects.toThrow();expect(await store.list()).toHaveLength(1);
  }
 });
 it('removes the device copy only after the exact set is acknowledged',async()=>{
  const store=memory(),onSynced=vi.fn();let request;
  await recoverQueuedWorkoutSet({entry,userId:'user-1',duration:500,store,onSynced,send:async(e,d)=>{request={e,d};return {status:'synced',record:{id:e.id}};}});
  expect(request).toEqual({e:entry,d:500});expect(await store.list()).toHaveLength(0);expect(onSynced).toHaveBeenCalledOnce();
 });
 it('never recovers another account or a changed local payload',async()=>{
  const store=memory(),send=vi.fn();
  await expect(recoverQueuedWorkoutSet({entry,userId:'someone-else',store,send})).rejects.toThrow();
  await expect(recoverQueuedWorkoutSet({entry:{...entry,payload:{...entry.payload,reps:9}},userId:'user-1',store,send})).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();expect(await store.list()).toHaveLength(1);
 });
 it('uses the last recorded duration without extrapolating a running timer',()=>{
  const storage={getItem:()=>JSON.stringify({version:2,elapsedMs:120000,paused:false,savedAt:1})};
  expect(savedWorkoutSeconds(storage,'user-1','workout-1')).toBe(120);
  expect(savedWorkoutSeconds({getItem:()=>'{bad'},'u','w')).toBeNull();
  expect(savedWorkoutSeconds({getItem:()=>JSON.stringify({version:2,elapsedMs:604800001})},'u','w')).toBeNull();
 });
 it('surfaces a conflicting set number before recovery and refuses active workouts',async()=>{
  const makeClient=completed=>({from:table=>{
   const result=table==='workout_logs'?{data:{id:'workout-1',completed_at:completed,cancelled_at:null}}:{data:[{id:'other',exercise_name:'Squat',programme_exercise_id:null,set_number:2,weight:35,reps:8}]};
   const chain={select:()=>chain,eq:()=>chain,order:async()=>result,maybeSingle:async()=>result};return chain;
  }});
  expect((await loadSetRecovery(makeClient('2026-12-08'),entry)).collision).toBe(true);
  await expect(loadSetRecovery(makeClient(null),entry)).rejects.toThrow('still active');
 });
});
