import {useEffect,useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import TabShell from '../../shell/TabShell.jsx';
import useMembership from '../../hooks/useMembership.js';
import {supabase} from '../../lib/supabaseClient.js';
import {dayKey,weekStart,addDays,loadWorkoutWeek} from '../../lib/workoutWeek.js';
import {loadRecentExerciseProgress} from '../../lib/loadExerciseProgress.js';
import {dateLabel,recapSummary,comparison,nextSession,nextLift,describeSets} from '../../lib/workoutRecap.js';
import {sceneStyle} from '../../lib/scenes.js';
import './workoutRecap.css';

async function loadPlan(user,today){
  const week=weekStart(today);
  const data=await loadWorkoutWeek({week,userId:user});
  if(data.fromDevice||data.week_start!==week)throw Error('Week unavailable');
  if(data.unfinished)return {next:{title:'Session in progress',text:'You have another workout open.',to:'/workout',action:'Return to workouts'},exercises:[]};
  let rows=[];
  if(data.programme){
    const result=await supabase.from('training_schedules').select('starts_on,slots')
      .eq('user_id',user).eq('programme_id',data.programme.id)
      .lte('starts_on',addDays(week,6)).order('starts_on',{ascending:false}).limit(8);
    if(result.error)throw result.error;
    rows=result.data||[];
  }
  return {next:nextSession(data,rows,today),exercises:data.exercises||[]};
}

async function getRating(user,log,lift){
  const {data,error}=await supabase.from('exercise_coach_feedback').select('effort')
    .eq('user_id',user).eq('log_id',log.id).eq('exercise_key',lift.key);
  if(error)throw error;
  return data?.[0]?.effort||'';
}

async function saveRating(user,log,lift,effort){
  const row={user_id:user,log_id:log.id,exercise_key:lift.key,exercise_id:lift.exerciseId||null,
    exercise_name:lift.name,effort,updated_at:new Date().toISOString()};
  const {error}=await supabase.from('exercise_coach_feedback').upsert(row,{onConflict:'user_id,log_id,exercise_key'});
  if(error)throw error;
}

function LiftReview({lifts,log,plan,premium,user}){
  const [index,select]=useState(0),[history,setHistory]=useState(),[effort,setEffort]=useState();
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[attempt,retry]=useState(0);
  const lift=lifts[index];
  useEffect(()=>{
    let active=true;
    setEffort(undefined);setHistory(undefined);setError('');
    loadRecentExerciseProgress(lift).then(data=>{if(active)setHistory(data);}).catch(()=>{if(active)setHistory(null);});
    if(premium)getRating(user,log,lift).then(value=>{if(active)setEffort(value);}).catch(()=>{if(active)setEffort(null);});
    return ()=>{active=false;};
  },[lift,log,premium,user,attempt]);
  async function rate(value){
    if(busy||effort===value)return;
    setBusy(true);setError('');
    try{await saveRating(user,log,lift,value);setEffort(value);}
    catch{setError('Rating wasn’t saved. Your workout is safe. Try again.');}
    finally{setBusy(false);}
  }
  const exercise=plan?.exercises?.find(e=>e.id===lift.rows[0]?.programme_exercise_id);
  return <section className="rc-lift">
    <div className="rc-tag">Your working sets</div>
    {lifts.length>1?<select aria-label="Review an exercise" value={index} disabled={busy}
      onChange={e=>{setHistory(undefined);setEffort(undefined);select(Number(e.target.value));}}>
      {lifts.map((l,i)=><option key={l.key} value={i}>{l.name}</option>)}
    </select>:<h2>{lift.name}</h2>}
    <div className="rc-result">{describeSets(lift.rows)}</div>
    <div className="rc-difference">{history===undefined?'Checking previous sets…':comparison(lift,log,history)}</div>
    {premium&&effort!=null&&<>
      <h3>How did this exercise feel?</h3>
      <div className="rc-buttons" role="group" aria-label="Save effort rating">
        {[['easy','Too easy'],['right','About right'],['hard','Too hard']].map(([value,label])=>
          <button type="button" key={value} aria-pressed={effort===value} disabled={busy} onClick={()=>rate(value)}>{label}</button>)}
      </div>
      <p role="status">{busy?'Saving rating…':nextLift(lift,log,history,exercise,effort)}</p>
    </>}
    {error&&<p role="alert">{error}</p>}
    {(history===null||effort===null)&&<p>{effort===null?'Rating unavailable. ':''}<button disabled={busy} onClick={()=>retry(v=>v+1)}>Retry exercise details</button></p>}
  </section>;
}

function Next({plan,premium,retry}){
  if(!premium)return <section className="rc-next">
    <div className="rc-tag">Next session</div><h2>Pick up where you left off</h2>
    <p>Open Records next time to see your sets. You can set a target now or leave it for later.</p>
    <Link to="/workout/stats">Review targets →</Link>
  </section>;
  if(!plan)return <section className="rc-next">
    <h2>{plan===null?'Your workout is saved':'Checking your next session…'}</h2>
    {plan===null&&<><p>We couldn’t refresh your plan.</p><button onClick={retry}>Retry plan</button></>}
  </section>;
  const n=plan.next;
  return <section className="rc-next">
    <div className="rc-tag">Next up{n.date?' · '+n.date:''}</div>
    <h2>{n.title}</h2>{n.text&&<p>{n.text}</p>}
    <div className="rc-links"><Link to={n.to}>{n.action} →</Link>
      {n.plan&&<Link to={'/workout?plan='+n.plan}>{n.plan==='current'?'Edit week':'Plan next week'}</Link>}
    </div>
  </section>;
}

export default function WorkoutRecap({log,user}){
  const {premium,checking,member}=useMembership(user);
  const [today,setToday]=useState(dayKey),[attempt,retry]=useState(0),[plan,setPlan]=useState();
  const summary=useMemo(()=>recapSummary(log),[log]);
  useEffect(()=>{
    const timer=setInterval(()=>setToday(dayKey()),60000);
    return ()=>clearInterval(timer);
  },[]);
  useEffect(()=>{
    if(!premium)return;
    let active=true;
    setPlan(undefined);
    loadPlan(user,today).then(p=>{if(active)setPlan(p);}).catch(()=>{if(active)setPlan(null);});
    return ()=>{active=false;};
  },[premium,user,today,attempt]);
  return <TabShell title="Workout recap" active="workout" showKicker={false}>
    <div className="rc">
      <div className="rc-nav"><Link to="/workout">← Workouts</Link>
        <Link to={'/workout/history/'+log.id}>View full log →</Link></div>
      <section className="rc-summary">
        <div className="rc-image" style={sceneStyle(summary.scene)}>
          <div className="rc-saved">✓ Workout saved</div>
          <h1>{summary.name}</h1>
          <p>{dateLabel(dayKey(new Date(log.completed_at)))}</p>
        </div>
        <div className="rc-stats">
          <div><b>{summary.duration}</b>Duration</div>
          <div><b>{summary.sets}</b>Working sets</div>
          <div><b>{summary.volume.toLocaleString('en-ZA')} kg</b>Volume</div>
        </div>
      </section>
      <div className="rc-grid">
        {checking&&!member?<p role="status">Checking your plan…</p>:<Next premium={premium} plan={plan} retry={()=>retry(v=>v+1)}/>}
        {summary.lifts.length>0&&<LiftReview lifts={summary.lifts} log={log} plan={plan} premium={premium} user={user}/>}
      </div>
      <div className="rc-footer"><Link to="/workout/achievements">Achievement cards →</Link><Link to="/workout">Done</Link></div>
    </div>
  </TabShell>;
}
