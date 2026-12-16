export function classifySyncError(error){
 const message=String(error?.message||'');
 if(message.includes('CONFLICT:'))return {status:'conflict',message:message.replace(/^.*CONFLICT:\s*/,'')};
 if(/membership|premium|paid/i.test(message))return {status:'blocked',message:'Your entry is still on this device. Refresh your account and retry syncing.'};
  if(['42501','P0001','23514','22P02','23503','PGRST301'].includes(error?.code)||/sign in|jwt|permission|invalid/i.test(message))return {status:'blocked',message:'This entry needs review or renewed sign-in before syncing.'};
 return {status:'queued',message:'Connection unavailable. Your entry is still on this device.'};
}
export function retryDelay(attempt){return Math.min(300000,2000*2**Math.min(attempt,8));}
// Never remove a food while its save may still be in flight: a late save could
// otherwise put it back after the deletion. Keep the queued copy on failure.
export async function settleFoodBeforeRemoval({id,userId,online,sync,list}){
 if(!online())throw Error('Connect to the internet before removing this food.');
 await sync(userId);
 if((await list(userId)).some(entry=>entry.id===id))throw Error('This food has not finished syncing. Please retry sync before removing it.');
}
export function validSyncAck(result,id){
 return result?.status==='removed'&&result.record==null||result?.status==='synced'&&result.record?.id===id;
}
// A recovery never clears a local copy unless the server confirms that exact set.
export async function recoverQueuedWorkoutSet({entry,userId,duration,store,send,onSynced=()=>{}}){
 if(!entry||entry.kind!=='set'||entry.userId!==userId)throw Error('This set is unavailable on this device.');
 const current=(await store.list(userId)).find(row=>row.id===entry.id);
 if(!current)throw Error('This set is no longer waiting on this device. Refresh your workout history.');
 if(JSON.stringify(current.payload)!==JSON.stringify(entry.payload))throw Error('This set changed on this device. Review it again.');
 const token=crypto.randomUUID();const claimed=await store.claim(entry.id,userId,token,Date.now(),true);
 if(!claimed)throw Error('This set is already syncing or is no longer available.');
 try{
  const result=await send(claimed,duration);
  if(result?.status!=='synced'||result.record?.id!==entry.id)throw Error('The set was not confirmed. It remains saved on this device.');
  await store.finish(entry.id,userId,token,null);
  onSynced({...claimed,result});return result;
 }catch(error){await store.finish(entry.id,userId,token,{status:'conflict',message:'The outcome is not confirmed. Review the workout before retrying.'});throw error;}
}
export function makeQueuedLog(userId,kind,payload,id,now=Date.now()){
 if(!userId||!['food','set'].includes(kind)||!id||!payload||JSON.stringify(payload).length>16000)throw Error('Check the entry before saving.');
 return {id,userId,kind,payload,createdAt:now,status:'queued',attempts:0,nextAttemptAt:0};
}
// Dependencies are injected so failure/retry behaviour can be verified without a network.
export async function syncQueueBatch({userId,store,send,onSynced=()=>{},onClaim=()=>{},now=Date.now,online=()=>true}){
 const entries=(await store.list(userId)).sort((a,b)=>a.createdAt-b.createdAt);
 for(const candidate of entries){
  if(!online())break;
  if(candidate.userId!==userId||!['queued','sending'].includes(candidate.status)||candidate.nextAttemptAt>now())continue;
  const token=crypto.randomUUID();const entry=await store.claim(candidate.id,userId,token,now());
  if(!entry)continue;
  onClaim(entry);
  try{
   const result=await send(entry);
   await store.finish(entry.id,userId,token,null);
   onSynced({...entry,result});
  }catch(error){
   const failure=classifySyncError(error),attempts=entry.attempts+1;
   await store.finish(entry.id,userId,token,{...failure,attempts,status:attempts>=8&&failure.status==='queued'?'blocked':failure.status,nextAttemptAt:now()+retryDelay(attempts)});
   if(failure.status==='queued')break;
  }
 }
}
