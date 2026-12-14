import {useEffect,useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import TabShell from '../../shell/TabShell.jsx';
import {useAuth} from '../../context/AuthContext.jsx';
import {dayKey} from '../../lib/workoutWeek.js';
import {loadPatterns} from '../../lib/loadPatterns.js';
import {dayNames,dateText,ratingNames,trainingPatterns} from '../../lib/trainingPatterns.js';
import {sceneStyle} from '../../lib/scenes.js';
import './patterns.css';

function Headline({r}){
  const shift=r.moves[0],day=r.consistent;
  const headline=shift?dayNames[shift.to]+'s may fit better':day?day.name+'s are a regular fixture':
    r.count?'Your week is taking shape':'Start with one workout';
  const body=shift?'You planned '+shift.name+' for '+dayNames[shift.i]+'. You logged it on '+dayNames[shift.to]+' in '+shift.n+' of '+shift.dates.length+' planned weeks.':
    day?'You trained on '+day.dates.length+' of the last '+r.weeks+' '+day.name+'s. Keep that day in mind when you plan next week.':
    r.count?'You logged '+r.count+' '+(r.count===1?'workout':'workouts')+' across '+r.activeWeeks+' of '+r.weeks+' weeks. No weekday stands out yet.':
    'Finish a workout with a working set. It will appear here after the week ends on Sunday.';
  return <section className="pt-hero" style={sceneStyle(shift?'drills':day?'cardio':'full')}>
    <div className="pt-tag">{dateText(r.start)} – {dateText(r.end)} · {r.weeks} full weeks</div>
    <h2>{headline}</h2><p>{body}</p>
    <Link to={r.hasProgramme&&r.count?'/workout?plan=next':'/workout'}>
      {r.hasProgramme&&r.count?'Review next week':'Open workouts'} →</Link>
  </section>;
}

function Rhythm({r}){
  const [selected,set]=useState(null);
  const chosen=selected??r.moves[0]?.to??dayNames.indexOf(r.consistent?.name);
  const day=r.days[chosen];
  return <section className="pt-box">
    <div className="pt-tag">Weekly rhythm</div>
    <h2>When you trained</h2>
    <p>Weeks with a workout on each day</p>
    <div className="pt-bars" role="group" aria-label="Select a day for its dates">
      {r.days.map((d,i)=><button key={i} aria-pressed={chosen===i} onClick={()=>set(i)}
        aria-label={d.name+', '+d.dates.length+' of '+r.weeks+' weeks'}>
        <b>{d.dates.length}</b>
        <span><i style={{height:100*d.dates.length/r.weeks+'%'}}/></span>
        {d.name.slice(0,3)}
      </button>)}
    </div>
    <div className="pt-note" aria-live="polite">{day?<><b>{day.name}s</b> · {day.dates.map(dateText).join(', ')||'No workout logged'}</>:'Choose a day to see the dates.'}</div>
    {r.moves.map(m=><details key={m.id+m.i}>
      <summary>{m.name} · {dayNames[m.i].slice(0,3)} → {dayNames[m.to].slice(0,3)}</summary>
      <p>Planned date and matching log in the same week</p>
      {m.dates.map(d=><div className="pt-line" key={d.planned}><span>{dateText(d.planned)}</span>
        {d.log?<Link to={'/workout/history/'+d.log}>{dateText(d.actual)} ↗</Link>:'No clear match'}
      </div>)}
    </details>)}
  </section>;
}

function LiftPanel({r}){
  const [id,set]=useState('');
  const lift=r.lifts.find(l=>l.id===id)||r.lifts[0];
  if(!lift)return <section className="pt-box">
    <div className="pt-tag">Lift history</div><h2>Building a comparison</h2>
    <p>We need three consecutive training dates for the same lift at the same top weight. Rate the effort after each exercise to see how it felt.</p>
    <Link to="/workout/stats">View exercise records →</Link>
  </section>;
  const {points,same,kg,rated,hard,delta}=lift;
  const latest=points.at(-1),high=Math.max(...points.map(p=>p.reps));
  const lastFour=rated.slice(-4);
  const changed=lastFour.length===4&&lastFour[0].effort===lastFour[1].effort&&
    lastFour[2].effort===lastFour[3].effort&&lastFour[1].effort!==lastFour[2].effort;
  const rating=changed?'Your last two ratings were “'+ratingNames[lastFour[3].effort]+'”. The two before that were “'+ratingNames[lastFour[0].effort]+'”.':
    rated.length<3?'Rate this exercise on three dates to compare effort.':
    hard>=2?'You marked this lift “Too hard” on '+hard+' of '+rated.length+' rated days.':
    'You rated '+rated.length+' days. First was “'+ratingNames[rated[0].effort]+'” and latest was “'+ratingNames[rated.at(-1).effort]+'”.';
  return <section className="pt-box">
    <div className="pt-tag">Strength & effort</div>
    <h2>{same>=3?'Same best set, '+same+' times':delta===0?'Back to your starting reps':Math.abs(delta)+' '+(Math.abs(delta)===1?'rep':'reps')+' '+(delta>0?'more':'fewer')+' at '+kg+' kg'}</h2>
    {r.lifts.length>1?<select aria-label="Choose a lift" value={lift.id} onChange={e=>set(e.target.value)}>
      {r.lifts.map(l=><option key={l.id} value={l.id}>{l.name} · {l.kg} kg</option>)}
    </select>:<h3>{lift.name} · {kg} kg</h3>}
    <p>Best reps at {kg} kg · {points.length} training dates</p>
    <div className="pt-reps">
      {points.map(p=><div className="pt-row" key={p.day}>
        <Link to={'/workout/history/'+p.log} aria-label={'Workout on '+dateText(p.day)}>{dateText(p.day)}</Link>
        <span><i style={{width:100*p.reps/high+'%'}}/></span>
        <b>{p.reps}</b><small className={'eff-'+p.effort}>{ratingNames[p.effort]||'Unrated'}</small>
      </div>)}
    </div>
    <div className="pt-note">{r.missingRatings?'Effort ratings couldn’t load.':rating}</div>
    <p>{same>=3?'Your best set stayed at '+latest.reps+' reps for the last '+same+' dates. Check your target and the rest of your sets before changing it.':'Compare the other sets before deciding on your next target.'}</p>
    <Link to="/workout/stats">Review targets →</Link>
  </section>;
}

export function PatternView({data,retry}){
  const [weeks,setWeeks]=useState(4);
  const r=useMemo(()=>trainingPatterns({...data,weeks}),[data,weeks]);
  return <div className="pt">
    <div className="pt-nav"><Link to="/workout">← Workouts</Link><span className="pt-tag">GymIQ Premium</span></div>
    <h1>Training patterns</h1>
    <div className="pt-switch" role="group" aria-label="Completed weeks">
      {[4,8].map(n=><button key={n} aria-pressed={weeks===n} onClick={()=>setWeeks(n)}>{n} weeks</button>)}
    </div>
    <Headline r={r}/>
    <Link to="/coach/adaptive">Explore these patterns with Adaptive Coach →</Link>
    {(r.missingPlan||r.missingRatings)&&<div role="status" className="pt-note">
      {r.missingPlan?'Schedule comparison unavailable. ':''}{r.missingRatings?'Effort unavailable. ':''}
      {retry&&<button onClick={retry}>Retry</button>}
    </div>}
    {!!r.count&&<div key={weeks} className="pt-grid"><Rhythm r={r}/><LiftPanel r={r}/></div>}
    <details className="pt-box">
      <summary>How we spot a pattern</summary>
      <p>Only full Monday–Sunday weeks count. The current week appears in <Link to="/workout/report">Weekly progress</Link>. We use finished workouts with working sets. Multiple workouts on one day count once in the chart.</p>
      <p>A weekday stands out after three occurrences and at least 60% of weeks. A schedule suggestion needs the same programme workout logged on the same alternative day in at least three weeks and 60% of its planned weeks. We use saved schedules for your active programme and leave out marked rest dates.</p>
      <p>We compare each lift’s most recent run of three or more dates at the same top weight. We skip assisted, split-side and uncatalogued lifts. Effort is your rating for the exercise that day. A repeated set alone can’t tell us whether you’ve stopped progressing.</p>
      <p>Nothing changes in your plan until you confirm it.</p>
    </details>
  </div>;
}

export default function TrainingPatterns(){
  const user=useAuth().profile?.id;
  const [today,setToday]=useState(dayKey),[refresh,set]=useState(0),[result,save]=useState(null);
  const key=user+'/'+today+'/'+refresh;
  useEffect(()=>{
    const timer=setInterval(()=>setToday(dayKey()),60000);
    return ()=>clearInterval(timer);
  },[]);
  useEffect(()=>{
    if(!user)return;
    let cancelled=false;
    loadPatterns(user,today,()=>cancelled).then(data=>{if(!cancelled)save({key,data});})
      .catch(()=>{if(!cancelled)save({key,error:true});});
    return ()=>{cancelled=true;};
  },[user,today,key]);
  const retry=()=>set(i=>i+1);
  return <TabShell title="Training patterns" active="workout" showKicker={false}>
    {result?.key!==key?<p role="status">Reading your training history…</p>:result.error?
      <p role="alert">Couldn’t load training history. <button onClick={retry}>Try again</button></p>:
      <PatternView data={result.data} retry={retry}/>}
  </TabShell>;
}
