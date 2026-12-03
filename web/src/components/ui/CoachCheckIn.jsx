import {useEffect, useRef, useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import {getAiConsent} from '../../lib/aiConsent.js';
import {dayKey} from '../../lib/workoutWeek.js';
import {weeklyCoachCheckIn} from '../../lib/weeklyCoachCheckIn.js';
import './coachCheckIn.css';

async function loadPart(name){
  const {data,error}=await supabase.functions.invoke('gymiq-coach-tool',{body:{name,args:{},offset:new Date().getTimezoneOffset()}});
  if(error||data?.error)throw Error(data?.error||'Could not load your check-in. Please try again.');
  return data;
}

export default function CoachCheckIn({onTalk,autoOpen=false}) {
  const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [open,setOpen]=useState(autoOpen),inFlight=useRef(false);
  async function load(){
    if(inFlight.current)return;
    if(!getAiConsent()){setError('AI sharing is turned off in Coach settings.');return;}
    inFlight.current=true;
    setBusy(true);setError('');
    try {const data=await loadPart('get_weekly_checkin');setResult(weeklyCoachCheckIn(data,data,dayKey()));}
    catch(e){setError(e.message||'Could not load your check-in. Please try again.');}
    finally{inFlight.current=false;setBusy(false);}
  }
  useEffect(()=>{if(autoOpen){setOpen(true);void load();}},[autoOpen]);
  return <details className="coach-checkin" open={open} onToggle={e=>{const next=e.currentTarget.open;setOpen(next);if(next&&!result&&!inFlight.current)void load();}}>
    <summary><span><strong>Your weekly check-in</strong><small>Training, food and weight trends</small></span><span aria-hidden="true">＋</span></summary>
    <div className="coach-checkin-content">
      {busy&&<p role="status">Loading your recent records…</p>}
      {error&&<p role="alert">{error} <button type="button" className="btn btn-ghost" onClick={load}>Try again</button></p>}
      {result&&<><p className="coach-checkin-period">Last 7 days</p><dl>
        <div><dt>Finished workouts</dt><dd>{result.workouts===null?'Not available':`${result.trainingMayBeIncomplete?'At least ':''}${result.workouts}${!result.trainingMayBeIncomplete&&result.previousWorkouts!==null?` · ${result.previousWorkouts} previous 7 days`:''}`}</dd></div>
        <div><dt>Food diary</dt><dd>{!result.foodKnown?'Not available':result.completeFoodDays?`${result.completeFoodDays} complete ${result.completeFoodDays===1?'day':'days'} · ${result.averageKcal.toLocaleString()} kcal average`:'No complete days recorded'}</dd></div>
        <div><dt>Weight trend</dt><dd>{result.weightChange===null?'More check-ins needed':Math.abs(result.weightChange)<0.05?'Steady':`${Math.abs(result.weightChange).toFixed(1)} kg ${result.weightChange>0?'up':'down'} vs previous week`}</dd></div>
      </dl><p><strong>Next step:</strong> {result.nextStep}</p><p className="coach-checkin-note">Based on synced records. Food averages use days you marked complete; weight trends need at least two check-ins in each week.</p>
      <p className="subtle">Live coach: 20 min per calendar month, counted in started minutes. Camera starts off.</p><div className="coach-checkin-actions"><button type="button" className="btn btn-secondary" onClick={load} disabled={busy}>Refresh</button><button type="button" className="btn btn-primary" onClick={onTalk}>Discuss with Live coach</button></div></>}
    </div>
  </details>;
}


