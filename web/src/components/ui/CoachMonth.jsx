import {useEffect,useState} from 'react';
import {addDays,dayKey} from '../../../../supabase/functions/_shared/workoutWeek.js';
import {supabase,storedSession} from '../../lib/supabaseClient.js';
import {liveMemory} from '../../lib/liveMemory.js';

const count=(n,label)=>n+' '+label+(n===1?'':'s');
const performance=p=>(p.side?p.side+' ':'')+p.kg+' kg × '+p.reps+' · '+p.date;

export default function CoachMonth({user}){
  const [open,setOpen]=useState(false);
  const [day,setDay]=useState(()=>dayKey().slice(0,7)+'-01');
  const [state,setState]=useState(null);
  const current=dayKey().slice(0,7)+'-01';
  useEffect(()=>{
    if(!open)return;
    let active=true;
    const valid=()=>active&&storedSession()?.user?.id===user;
    const memory=liveMemory(supabase,user,valid);
    setState(null);
    const args={period:'month',day};
    Promise.allSettled([memory.month(day),memory.read({...args,area:'nutrition'})])
      .then(([training,food])=>{if(valid())setState({history:training.value,food:food.value});});
    return ()=>{active=false;memory.clear();};
  },[day,user,open]);
  const {history,food}=state||{};
  const month=date=>date.slice(0,7)+'-01';
  return <details className="lcm" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Monthly workouts and nutrition</summary>
    {open&&<><div className="lcm-nav">
      <button type="button" aria-label="Previous month" onClick={()=>setDay(month(addDays(day,-1)))}>‹</button>
      <b>{new Date(day+'T12:00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</b>
      <button type="button" aria-label="Next month" disabled={day>=current} onClick={()=>setDay(month(addDays(day,32)))}>›</button>
    </div>
    {!state?<p role="status">Loading synced history…</p>:<>
      {history?<><p>{count(history.completed,'workout')} · {count(history.working_sets,'working set')}</p>
        {history.sessions.map((session,i)=><details key={day+i}>
          <summary>{session.day.slice(-2)} · {session.workout}</summary>
          <p>{count(session.working_sets,'set')}{session.minutes?' · '+session.minutes+' min':''}</p>
          {!session.logged.length&&<p>No detailed sets saved.</p>}
          {session.logged.map(e=><div key={e.name}><b>{e.name}</b><br/>{e.sets.map(([kg,reps,left,leftReps])=>
            (kg??'–')+' kg × '+(reps??'–')+(leftReps!=null?' / L '+(left??'–')+' kg × '+leftReps:'')).join(' · ')}</div>)}
        </details>)}
        {history.bests.length>0&&<details><summary>Exercise records this month</summary>
          {history.bests.map((g,i)=><p key={i}><b>{g.exercise}</b><br/>Top load · {performance(g.best)}<br/>Most reps · {performance(g.most)}</p>)}
        </details>}
        {history.comparisons?.length>0&&<details><summary>Recent comparisons</summary>
        {history.comparisons.map((c,i)=><p key={i}><b>{c.exercise}</b><br/>{c.previous} → {c.latest}<br/>
        {c.matched_set?<>Set {c.matched_set.set} {c.matched_set.side} · {c.matched_set.kg} kg · {c.matched_set.previous_reps} → {c.matched_set.latest_reps} reps</>:<>{c.previous_sets} → {c.latest_sets} sets</>}</p>)}</details>}
      </>:<p>Training history unavailable.</p>}
      <h3>Nutrition</h3>
      {food?<p>{count(food.days_logged,'day')} logged · {food.days_complete} marked complete<br/>{food.average_complete_kcal!=null?food.average_complete_kcal+' kcal per complete day':'No complete days with food entries to average.'}
        {food.mean_vs_guide_kcal!=null&&<><br/>Average against guide · {food.mean_vs_guide_kcal>0?'+':''}{food.mean_vs_guide_kcal} kcal</>}
        </p>:<p>Nutrition history unavailable.</p>}
      <p>Synced records as of now. Open a workout to see exercises performed.</p>
    </>}
    </>}
  </details>;
}
