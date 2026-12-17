import {appleInstallMode,watchAppleResume} from '../lib/appleInstall.js';
import {markFeature} from '../lib/featureResearch.js';
import {reportClientIssue} from '../lib/clientIssues.js';
import {createContext,useContext,useEffect,useState,useRef} from 'react';
import {useAuth} from './AuthContext.jsx';
import {queueStore,queueLog,syncPending,retryPending,forgetPending,subscribeQueue,subscribeSynced,recoverPendingWorkoutSet} from '../lib/logQueue.js';
const Context=createContext(null);
export const useLogSync=()=>useContext(Context);
export function LogSyncProvider({children}){
 const {profile}=useAuth(),userId=profile?.id;
 const lastReportedFailure=useRef('');
 const [pending,setPending]=useState([]),[online,setOnline]=useState(navigator.onLine),[error,setError]=useState(''),[syncing,setSyncing]=useState(false);
 useEffect(()=>{
  let active=true;setPending([]);setError('');
  async function refresh(){if(!userId)return;try{const entries=await queueStore.list(userId);if(active)setPending(entries);}catch(e){if(active)setError(e.message);}}
  async function flush(){if(!userId||!navigator.onLine)return;try{await syncPending(userId);}catch(e){if(active)setError(e.message);}await refresh();}
  const remove=subscribeQueue(refresh),synced=subscribeSynced(refresh);
  const connection=()=>{setOnline(navigator.onLine);if(navigator.onLine)void flush();};
  window.addEventListener('online',connection);window.addEventListener('offline',connection);
  const stopResume=appleInstallMode()==='installed'?watchAppleResume(connection):null;
  const interval=setInterval(flush,15000);void refresh();void flush();
  return()=>{active=false;stopResume?.();remove();synced();clearInterval(interval);window.removeEventListener('online',connection);window.removeEventListener('offline',connection);};
 },[userId]);
 useEffect(()=>{
  if(!online||!userId)return;
  const failures=pending.filter(entry=>entry.attempts>0).map(entry=>`${entry.id}:${entry.attempts}`).sort().join(',');
  const signature=error||failures?`${userId}:${error}:${failures}`:'';
  if(signature&&signature!==lastReportedFailure.current)reportClientIssue(userId,'sync_failed');
  lastReportedFailure.current=signature;
 },[error,online,userId,pending]);
 async function enqueue(kind,payload,id){
  if(!userId)throw Error('Sign in before logging.');
  const entry=await queueLog(userId,kind,payload,id);
  if(kind==='food'||kind==='set')markFeature(kind==='food'?'food':'sets');
  // The durable save is the acknowledgement. A follow-up UI read must not turn
  // an already saved entry into an apparent failure or leave its row locked.
  setPending(rows=>[...rows.filter(row=>row.id!==entry.id),entry]);setError('');
  void syncPending(userId).catch(e=>setError(e.message));return entry;
 }
 async function retry(){if(!userId||syncing)return;setSyncing(true);setError('');try{await retryPending(userId);}catch(e){setError(e.message);}finally{setSyncing(false);}}
 return <Context.Provider value={{pending:pending.filter(e=>e.userId===userId),online,error,syncing,enqueue,retry,forget:id=>forgetPending(id,userId),recover:(entry,duration)=>recoverPendingWorkoutSet(entry,userId,duration)}}>{children}</Context.Provider>;
}
