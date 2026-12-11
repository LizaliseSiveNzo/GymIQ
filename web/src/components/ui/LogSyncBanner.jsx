import {useState} from 'react';
import {useLogSync} from '../../context/LogSyncContext.jsx';
import {supabase} from '../../lib/supabaseClient.js';
import {savedWorkoutSeconds,loadSetRecovery,describeSet,describeDuration} from '../../lib/recoverWorkoutSet.js';
import './quickLogging.css';
export default function LogSyncBanner(){
 const sync=useLogSync(),[removing,setRemoving]=useState(null),[removeError,setRemoveError]=useState(''),[review,setReview]=useState(null),[reviewError,setReviewError]=useState(''),[reviewBusy,setReviewBusy]=useState(false);
 async function openReview(entry){
  setRemoving(null);setReview({entry});setReviewError('');setReviewBusy(true);
  try{const details=await loadSetRecovery(supabase,entry);const seconds=savedWorkoutSeconds(localStorage,entry.userId,entry.payload.log_id);setReview({entry,...details,seconds});}
  catch(e){setReviewError(e.message||'Could not load the workout.');}finally{setReviewBusy(false);}
 }
 async function recover(){
  if(!review?.workout||review.collision||reviewBusy)return;
  setReviewBusy(true);setReviewError('');
  try{await sync.recover(review.entry,review.seconds);setReview(null);}
  catch(e){setReviewError(e.message||'Could not recover this set. It remains on this device.');}finally{setReviewBusy(false);}
 }
 if(!sync||sync.online&&!sync.pending.length&&!sync.error)return null;
 return <section className="log-sync-banner" aria-label="Log sync status"><div role="status"><strong>{sync.pending.length?`${sync.pending.length} ${sync.pending.length===1?'entry':'entries'} waiting to sync`:sync.online?'Device storage needs attention':'You’re offline'}</strong><p>{sync.pending.length?'Saved on this device. They enter your online diary and stats after sync.':'Saved training and food records are available. AI, payments and starting or reopening workout sessions need a connection.'}</p>{sync.error&&<p role="alert">{sync.error}</p>}</div>
  {sync.pending.length>0&&<><button className="btn btn-secondary" disabled={sync.syncing} onClick={sync.retry}>{sync.syncing?'Syncing…':'Sync now'}</button><details><summary>Review pending entries</summary>{sync.pending.map(e=><div className="log-sync-entry" key={e.id}><div><strong>{e.payload.name||e.payload.exercise_name}</strong><small>{e.kind==='food'?e.payload.day:'Workout set'} · {e.status==='sending'?'Syncing':e.status==='conflict'?'Needs a decision':e.status==='blocked'?'Needs attention':e.everSent?'Sync outcome pending':'Waiting'}{e.message?` · ${e.message}`:''}</small></div><div>{e.kind==='set'&&<button className="btn btn-secondary" disabled={!sync.online||reviewBusy} onClick={()=>openReview(e)}>Review workout set</button>}<button className="btn btn-ghost" disabled={reviewBusy} onClick={()=>{setReview(null);setRemoving(e);}}>Remove queued copy</button></div></div>)}</details></>}
  {review&&<div className="log-sync-confirm" role="region" aria-label="Review workout set"><strong>Recover workout set</strong>{reviewBusy&&!review.workout&&<p role="status">Loading workout…</p>}{reviewError&&<p role="alert">{reviewError}</p>}{review.workout&&<><p>Finished workout · {review.workout.log_date||new Date(review.workout.completed_at).toLocaleDateString()}</p><p><strong>{review.entry.payload.exercise_name} · Set {review.entry.payload.set_number}</strong><br/>{describeSet(review.entry.payload)}</p><p>Already in this workout: {review.sets.length?review.sets.map(s=>`Set ${s.set_number}: ${describeSet(s)}`).join(' · '):'No sets for this exercise.'}</p>{review.collision&&<p role="alert">A different set already uses this number. Compare it in workout history; your offline copy will stay here.</p>}{review.seconds!=null&&review.seconds>(review.workout.duration_sec||0)&&<p>Your device recorded {describeDuration(review.seconds)}. Recovering this set will also preserve that longer duration.</p>}<button className="btn btn-secondary" disabled={reviewBusy||review.collision} onClick={recover}>{reviewBusy?'Saving…':'Add set to finished workout'}</button></>}<button className="btn btn-ghost" disabled={reviewBusy} onClick={()=>{setReview(null);setReviewError('');}}>Close</button></div>}
  {removing&&<div className="log-sync-confirm" role="group" aria-label="Remove queued copy"><p>Remove “{removing.payload.name||removing.payload.exercise_name}” from this device’s queue? If syncing has started, first finish syncing and then remove it from your diary or workout history.</p>{removeError&&<p role="alert">{removeError}</p>}<button className="btn btn-ghost" onClick={()=>{setRemoving(null);setRemoveError('');}}>Keep entry</button><button className="btn btn-secondary" onClick={async()=>{try{setRemoveError('');await sync.forget(removing.id);setRemoving(null);}catch(e){setRemoveError(e.message);}}}>Remove queued copy from device</button></div>}
 </section>;
}
