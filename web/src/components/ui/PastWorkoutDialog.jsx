import {useEffect,useRef,useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import './pastWorkoutDialog.css';

// A brief activity record does not invent sets, weights or duration.
export default function PastWorkoutDialog({day,initialTitle='',recordId,onClose,onSaved}) {
 const dialog=useRef(null),request=useRef(recordId||null),lock=useRef(false);
 const [title,setTitle]=useState(initialTitle),[saving,setSaving]=useState(false),[error,setError]=useState('');
 useEffect(()=>{if(dialog.current&&!dialog.current.open)dialog.current.showModal();},[]);
 function close(){if(!lock.current)onClose();}
 async function save(event){
  event.preventDefault();if(lock.current)return;
  if(!title.trim()){setError('Enter a workout name.');return;}
  if(!navigator.onLine){setError('Connect to save a past workout.');return;}
  lock.current=true;setSaving(true);setError('');
  try{
   request.current ||= crypto.randomUUID();
   const {data,error}=await supabase.rpc('save_manual_past_workout',{p_id:request.current,p_day:day,p_title:title.trim(),p_offset:new Date().getTimezoneOffset()});
   if(error)throw error;
   if(data!==request.current)throw Error('Could not confirm the save. Please retry.');
   onSaved(request.current,title.trim());
  }catch(e){setError(e.message||'Could not save. Please try again.');}
  finally{lock.current=false;setSaving(false);}
 }
 return <dialog ref={dialog} className="past-workout-dialog" aria-labelledby="past-workout-title" onCancel={e=>{e.preventDefault();close();}}>
  <div className="past-workout-heading"><h2 id="past-workout-title">{recordId?'Edit workout':'Add past workout'}</h2><button type="button" className="past-workout-close" aria-label="Close" disabled={saving} onClick={close}>×</button></div>
  <p className="past-workout-day">{day}</p>
  <form onSubmit={save}>
   <label>What did you do?<input autoFocus maxLength="120" required value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Full body workout" disabled={saving}/></label>
   <p className="past-workout-note">Records the workout day and name. It won’t add sets, weights or exercise records.</p>
   {error&&<p className="inline-error" role="alert">{error}</p>}
   <button type="submit" className="btn btn-primary btn-block" disabled={saving||!title.trim()}>{saving?'Saving…':'Save workout'}</button>
  </form>
 </dialog>;
}
