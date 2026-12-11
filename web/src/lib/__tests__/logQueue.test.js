import {describe,it,expect} from 'vitest';
import {makeQueuedLog,syncQueueBatch,classifySyncError,retryDelay,validSyncAck,settleFoodBeforeRemoval} from '../logQueueCore.js';
import {queueMealCard} from '../mealCardLog.js';
const food=(id,userId='owner')=>makeQueuedLog(userId,'food',{day:'2026-10-29',name:'Breakfast',slot:'breakfast',items:null,kcal:400},id,1);
function memory(entries){const rows=new Map(entries.map(e=>[e.id,structuredClone(e)]));return {rows,list:async uid=>[...rows.values()].filter(e=>e.userId===uid),put:async e=>{rows.set(e.id,e);},remove:async(id,uid)=>{if(rows.get(id)?.userId===uid)rows.delete(id);},discard:async(id,uid)=>{const e=rows.get(id);if(!e||e.userId!==uid)return 'missing';if(e.everSent)return 'sent';rows.delete(id);return 'removed';},claim:async(id,uid,token,now)=>{const e=rows.get(id);if(!e||e.userId!==uid||e.status==='sending'&&e.claimUntil>now||!['queued','sending'].includes(e.status)||e.nextAttemptAt>now)return null;const v={...e,status:'sending',everSent:true,claimToken:token,claimUntil:now+120000};rows.set(id,v);return v;},finish:async(id,uid,token,changes)=>{const e=rows.get(id);if(e?.userId!==uid||e.claimToken!==token)return;if(changes)rows.set(id,{...e,...changes,claimToken:null,claimUntil:0});else rows.delete(id);}};}
describe('durable log queue sync',()=>{
 it('requires an acknowledgement for the exact saved entry before removing its device copy',()=>{expect(validSyncAck({status:'synced',record:{id:'one'}},'one')).toBe(true);expect(validSyncAck({status:'removed',record:null},'one')).toBe(true);for(const response of [null,{},[],{status:'synced'},{status:'synced',record:{id:'other'}}])expect(validSyncAck(response,'one')).toBe(false);});
 it('keeps entries when offline without attempting a request',async()=>{const store=memory([food('a')]);let sent=0;await syncQueueBatch({userId:'owner',store,send:async()=>sent++,online:()=>false});expect(sent).toBe(0);expect(store.rows.size).toBe(1);});
 it('removes only an acknowledged entry, preserving other accounts',async()=>{const store=memory([food('a'),food('b','other')]),synced=[];await syncQueueBatch({userId:'owner',store,send:async e=>({record:{id:e.id}}),onSynced:e=>synced.push(e)});expect([...store.rows.keys()]).toEqual(['b']);expect(synced[0].id).toBe('a');});
 it('retains a stable ID and payload after a lost response for safe retry',async()=>{const original=food('stable'),store=memory([original]);await syncQueueBatch({userId:'owner',store,now:()=>100,send:async()=>{throw Error('Failed to fetch');}});expect(store.rows.get('stable')).toMatchObject({id:'stable',payload:original.payload,status:'queued',attempts:1});let sent=0;await syncQueueBatch({userId:'owner',store,now:()=>101,send:async()=>sent++});expect(sent).toBe(0);await syncQueueBatch({userId:'owner',store,now:()=>100000,send:async e=>{expect(e.id).toBe('stable');return {status:'synced'};}});expect(store.rows.size).toBe(0);});
 it('flags conflicts without changing the payload or silently overwriting the server',async()=>{const store=memory([food('a')]);await syncQueueBatch({userId:'owner',store,send:async()=>{throw {code:'P0001',message:'CONFLICT: Workout was cancelled'};}});expect(store.rows.get('a').status).toBe('conflict');let sent=0;await syncQueueBatch({userId:'owner',store,send:async()=>sent++});expect(sent).toBe(0);});
 it('blocks authentication and validation errors rather than retrying forever',()=>{for(const e of [{code:'42501'},{code:'P0001',message:'Active membership required'},{code:'23514'}])expect(classifySyncError(e).status).toBe('blocked');expect(retryDelay(99)).toBe(300000);});
 it('stops automatic retries after eight transient failures',async()=>{const store=memory([{...food('a'),attempts:7}]);await syncQueueBatch({userId:'owner',store,send:async()=>{throw Error('Failed to fetch');}});expect(store.rows.get('a').status).toBe('blocked');});
 it('does not lose a later entry when the first request fails',async()=>{const store=memory([food('a'),food('b')]);let sent=0;await syncQueueBatch({userId:'owner',store,send:async()=>{sent++;throw Error('Connection lost');}});expect(sent).toBe(1);expect(store.rows.size).toBe(2);});
 it('does not send food or a set removed while an earlier send is pending',async()=>{
  for(const entry of [food('b'),makeQueuedLog('owner','set',{exercise_name:'Squat'},'b',2)]){
   const store=memory([food('a'),entry]),sent=[];let release;const delay=new Promise(r=>{release=r});let started;const firstStarted=new Promise(r=>{started=r});
   const syncing=syncQueueBatch({userId:'owner',store,send:async e=>{sent.push(e.id);if(e.id==='a'){started();await delay;}return {status:'synced',record:{id:e.id}};}});
   await firstStarted;expect(await store.discard('b','owner')).toBe('removed');release();await syncing;expect(sent).toEqual(['a']);
  }
 });
 it('blocks removing an in-flight or uncertain entry and prevents simultaneous claims',async()=>{
  const store=memory([food('a')]);const first=await store.claim('a','owner','one',100);expect(first.status).toBe('sending');expect(await store.claim('a','owner','two',101)).toBeNull();expect(await store.discard('a','owner')).toBe('sent');await store.finish('a','owner','one',{status:'queued'});expect(await store.discard('a','owner')).toBe('sent');
 });
 it('acknowledges an already removed server record without recreating it',async()=>{const store=memory([food('a')]),results=[];await syncQueueBatch({userId:'owner',store,send:async()=>({status:'removed',record:null}),onSynced:e=>results.push(e.result)});expect(results).toEqual([{status:'removed',record:null}]);expect(store.rows.size).toBe(0);});
 it('gives each deliberate re-log a fresh ID, including when details change',async()=>{
  const queued=[],ids=['first','second','third'];
  const add=async(value,id)=>queued.push({id,value});
  const create=()=>ids.shift();
  for(const kcal of [400,400,500])await queueMealCard({name:'Oats',kcal},add,create);
  expect(queued.map(e=>e.id)).toEqual(['first','second','third']);
  expect(queued.map(e=>e.value.kcal)).toEqual([400,400,500]);
 });
 it('can log, remove and re-log the same or edited meal without a stale receipt hiding it',async()=>{
  const store=memory([]),receipts=new Map(),diary=new Map(),ids=['one','two','three'];
  const send=async e=>{if(receipts.has(e.id))return {status:diary.has(e.id)?'synced':'removed',record:diary.get(e.id)||null};receipts.set(e.id,e.payload);diary.set(e.id,{id:e.id,...e.payload});return {status:'synced',record:diary.get(e.id)};};
  const enqueue=async(payload,id)=>store.put(makeQueuedLog('owner','food',payload,id));
  for(const kcal of [400,400,500]){
   const id=await queueMealCard({name:'Oats',kcal},enqueue,()=>ids.shift());
   await syncQueueBatch({userId:'owner',store,send});
   expect(diary.get(id)?.kcal).toBe(kcal);
   diary.delete(id);
  }
  expect(receipts.size).toBe(3);
 });
 it('never discards an offline or unsynced food while removing it',async()=>{
  const store=memory([food('a')]);let syncCalls=0;
  const args={id:'a',userId:'owner',online:()=>false,sync:async()=>{syncCalls++;},list:store.list};
  await expect(settleFoodBeforeRemoval(args)).rejects.toThrow('Connect');
  expect(syncCalls).toBe(0);
  await expect(settleFoodBeforeRemoval({...args,online:()=>true})).rejects.toThrow('not finished syncing');
  expect(store.rows.has('a')).toBe(true);
  await settleFoodBeforeRemoval({...args,online:()=>true,sync:async()=>store.remove('a','owner')});
  expect(store.rows.has('a')).toBe(false);
 });
});
