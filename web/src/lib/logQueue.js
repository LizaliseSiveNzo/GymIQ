import {supabase} from './supabaseClient.js';
import {makeQueuedLog,syncQueueBatch,validSyncAck,settleFoodBeforeRemoval,recoverQueuedWorkoutSet} from './logQueueCore.js';
import {withSaveGuard} from './updateGuard.js';
let database;const listeners=new Set(),syncListeners=new Set(),running=new Map();
const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('gymiq-log-sync'):null;
const changed=()=>{listeners.forEach(fn=>fn());channel?.postMessage({type:'changed'});};
if(channel)channel.onmessage=({data})=>{if(data.type==='synced')syncListeners.forEach(fn=>fn(data.entry));listeners.forEach(fn=>fn());};
export const subscribeQueue=fn=>{listeners.add(fn);return()=>listeners.delete(fn);};
export const subscribeSynced=fn=>{syncListeners.add(fn);return()=>syncListeners.delete(fn);};
function db(){
 if(!database)database=new Promise((resolve,reject)=>{
  const request=indexedDB.open('gymiq-log-queue-v1',1);
  request.onupgradeneeded=()=>{const entries=request.result.createObjectStore('entries',{keyPath:'id'});entries.createIndex('userId','userId');};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(Error('Device storage is unavailable. Connect and retry before leaving this screen.'));
 });
 return database;
}
async function transaction(mode,operation){
 const database=await db();return new Promise((resolve,reject)=>{
  const tx=database.transaction('entries',mode),store=tx.objectStore('entries');let result;
  operation(store,value=>{result=value;});tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(Error('Could not save on this device. Keep this screen open and retry.'));tx.onabort=()=>reject(Error('Device save was interrupted. Please retry.'));
 });
}
export const queueStore={
 list:userId=>transaction('readonly',(store,done)=>{const r=store.index('userId').getAll(userId);r.onsuccess=()=>done(r.result);}),
 put:entry=>transaction('readwrite',store=>store.put(entry)),
 update:entry=>transaction('readwrite',store=>{const r=store.get(entry.id);r.onsuccess=()=>{if(r.result?.userId===entry.userId)store.put(entry);};}),
 remove:(id,userId)=>transaction('readwrite',store=>{const r=store.get(id);r.onsuccess=()=>{if(r.result?.userId===userId)store.delete(id);};}),
 claim:(id,userId,token,now,recovery=false)=>transaction('readwrite',(store,done)=>{const r=store.get(id);r.onsuccess=()=>{const e=r.result;if(!e||e.userId!==userId||e.status==='sending'&&e.claimUntil>now||!recovery&&(!['queued','sending'].includes(e.status)||e.nextAttemptAt>now))return done(null);const claimed={...e,status:'sending',everSent:true,claimToken:token,claimUntil:now+120000};store.put(claimed);done(claimed);};}),
 finish:(id,userId,token,changes)=>transaction('readwrite',store=>{const r=store.get(id);r.onsuccess=()=>{const e=r.result;if(e?.userId!==userId||e.claimToken!==token)return;if(changes)store.put({...e,...changes,claimToken:null,claimUntil:0});else store.delete(id);};}),
 discard:(id,userId)=>transaction('readwrite',(store,done)=>{const r=store.get(id);r.onsuccess=()=>{const e=r.result;if(!e||e.userId!==userId)return done('missing');if(e.everSent||e.status==='sending')return done('sent');store.delete(id);done('removed');};}),
 retry:(id,userId)=>transaction('readwrite',store=>{const r=store.get(id);r.onsuccess=()=>{const e=r.result;if(e?.userId===userId&&!['conflict','sending'].includes(e.status))store.put({...e,status:'queued',nextAttemptAt:0,attempts:0});};}),
};
export async function queueLog(userId,kind,payload,id=crypto.randomUUID()){
 return withSaveGuard(async()=>{
 const entries=await queueStore.list(userId);
 const existing=entries.find(e=>e.id===id);if(existing){if(existing.kind!==kind||JSON.stringify(existing.payload)!==JSON.stringify(payload))throw Error('This entry is already queued. Review it before changing its details.');return existing;}
 if(entries.length>=200)throw Error('Your device queue has 200 entries. Connect and sync before adding more.');
 const entry=makeQueuedLog(userId,kind,payload,id);await queueStore.put(entry);changed();return entry;
 });
}
export async function retryPending(userId){for(const entry of await queueStore.list(userId))await queueStore.retry(entry.id,userId);changed();return syncPending(userId);}
export async function forgetPending(id,userId){const result=await queueStore.discard(id,userId);changed();if(result==='sent')throw Error('This entry may already be saving or saved. Sync it, then remove it from your diary or workout history.');}
export async function prepareFoodRemoval(id,userId){
 return settleFoodBeforeRemoval({id,userId,online:()=>navigator.onLine,sync:syncPending,list:queueStore.list});
}
export async function recoverPendingWorkoutSet(entry,userId,duration){
 if(!navigator.onLine)throw Error('Connect to review and recover this set.');
 const result=await recoverQueuedWorkoutSet({entry,userId,duration,store:queueStore,send:async(row,seconds)=>{
  const {data:auth}=await supabase.auth.getSession();
  if(auth.session?.user.id!==userId)throw Error('Sign in again before recovering this set.');
  const {data,error}=await supabase.rpc('recover_finished_workout_set',{p_id:row.id,p_payload:row.payload,p_duration:seconds});
  if(error)throw Error(error.message||'Could not recover this set.');return data;
 },onSynced:row=>{syncListeners.forEach(fn=>fn(row));channel?.postMessage({type:'synced',entry:row});}});
 changed();return result;
}
export function syncPending(userId){
 if(running.has(userId))return running.get(userId);
 const run=syncQueueBatch({userId,store:queueStore,online:()=>true,onClaim:changed,send:async entry=>{
  const {data:auth}=await supabase.auth.getSession();if(auth.session?.user.id!==userId)throw {code:'42501',message:'Sign in to sync'};
  const {data,error}=await supabase.rpc('sync_log_entry',{p_id:entry.id,p_kind:entry.kind,p_payload:entry.payload});if(error)throw error;
  if(!validSyncAck(data,entry.id))throw Error('Sync confirmation was incomplete. Your entry is still saved on this device.');return data;
 },onSynced:entry=>{syncListeners.forEach(fn=>fn(entry));channel?.postMessage({type:'synced',entry});}}).finally(()=>{running.delete(userId);changed();});
 running.set(userId,run);return run;
}
