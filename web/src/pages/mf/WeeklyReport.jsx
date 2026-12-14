import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import TabShell from '../../shell/TabShell.jsx';
import {useAuth} from '../../context/AuthContext.jsx';
import {supabase} from '../../lib/supabaseClient.js';
import {loadExerciseProgress} from '../../lib/loadExerciseProgress.js';
import {dayKey,loadWorkoutWeek} from '../../lib/workoutWeek.js';
import {reportPeriod,weeklyReport} from '../../lib/weeklyReport.js';
import {sceneStyle} from '../../lib/scenes.js';
import './weeklyReport.css';

const label=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const range=(start,end)=>start===end?label(start):label(start)+' – '+label(end);
const signed=n=>n>0?'+'+n:String(n);
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

async function getReport(period,userId,cancelled){
  const [history,catalogue,muscles,week,diary]=await Promise.all([
    loadExerciseProgress(cancelled),
    supabase.from('exercises').select('id,name,primary_muscle_id'),
    supabase.from('muscles').select('id,name').order('sort_order'),
    loadWorkoutWeek({week:period.start,userId}).catch(()=>null),
    supabase.rpc('nutrition_period',{p_day:period.end,p_offset:new Date().getTimezoneOffset()}).then(
      result=>result.error?null:result.data,()=>null),
  ]);
  if(cancelled())return;
  const metaError=catalogue.error||muscles.error;
  const reliable=week&&!week.fromDevice&&week.week_start===period.start;
  const report=weeklyReport({period,week:reliable?week:null,history,food:diary,
    catalogue:metaError?[]:catalogue.data||[],muscles:metaError?[]:muscles.data||[]});
  return {...report,missingWeek:!reliable,missingMuscles:!!metaError};
}

function Highlights({report:r}){
  const {start,end,previous,priorStart,priorEnd}=r.period;
  const comparison=range(priorStart,priorEnd);
  const title=r.goal?r.completed===r.goal?'Programme complete':r.completed+' of '+r.goal+' workouts':r.logged+' '+(r.missingWeek?'tracked ':'')+(r.logged===1?'workout':'workouts');
  return <section className="wr-highlights" aria-label="Training summary">
    <div className="wr-picture" style={sceneStyle(r.goal&&r.completed===r.goal?'mobility-falls':'back')}>
      <span className="wr-tag">{previous?'Last week':'This week so far'} · {range(start,end)}</span>
      <h2>{title}</h2>
      {r.goal>0&&<><div className="wr-segments" aria-hidden="true">
        {Array.from({length:r.goal},(_,i)=><i key={i} className={i<r.completed?'done':''}/>)}
      </div><span>{r.completed===r.goal?'All '+r.goal+' planned sessions logged':r.goal-r.completed+' left in your programme'}</span></>}
    </div>
    <div className="wr-stats">
      <div><b>{r.logged}</b><span>{r.missingWeek?'With sets':'Workouts'}</span></div>
      <div><b>{r.sets}</b><span>Working sets</span></div>
      <div><b>{r.records.length}</b><span>Weight PRs</span></div>
    </div>
    <p>{r.priorSets? (r.sets===r.priorSets?'Same set count':signed(r.sets-r.priorSets)+' working sets')+' vs '+comparison+'.':'No working sets recorded for '+comparison+'.'}</p>
    {r.sets>0&&<Link className="wr-share" to={'/workout/achievements?week='+(previous?'last':'current')}>Preview weekly card →</Link>}
    {r.manual>0&&<p>Manually added workouts count as sessions only.</p>}
    {r.missingWeek&&<p>Plan unavailable for this week. Only sessions with recorded sets are counted.</p>}
  </section>;
}

function Strength({matches,records}){
  return <section className="wr-box">
    <div className="wr-tag">Strength</div><h2>At the same weight</h2>
    {matches.length===0&&<p>Log the same lift at the same weight in both periods to compare your best reps.</p>}
    {matches.map(m=><div key={m.id} className="wr-lift">
      <div><b>{m.name}</b><small>{m.load} kg · {m.from} → {m.to} reps</small></div>
      <strong>{m.from===m.to?'Level':signed(m.to-m.from)+' '+(Math.abs(m.to-m.from)===1?'rep':'reps')}</strong>
    </div>)}
    {records.length>0&&<div className="wr-records"><div className="wr-tag">Personal records · Heaviest load</div>
      {records.map(r=><div key={r.id}><b>{r.name}</b><span>{r.best} kg × {r.bestReps} · previous best {r.bestBefore} kg</span></div>)}
    </div>}
    <Link to="/workout/stats">Exercise records →</Link>
  </section>;
}

function Muscles({parts,unmapped,missingMuscles}){
  const max=Math.max(1,...parts.map(p=>Math.max(p.primary,p.prior)));
  return <section className="wr-box">
    <div className="wr-tag">Muscle groups</div><h2>Where your sets went</h2>
    {!!parts.length&&<div className="wr-key"><span>Selected week</span><span>Previous period</span></div>}
    {parts.map(p=><div className="wr-part" key={p.id}>
      <div><b>{p.name}</b><span>{p.primary} vs {p.prior}</span></div>
      <i style={{width:100*p.primary/max+'%'}}/><i style={{width:100*p.prior/max+'%'}}/>
    </div>)}
    {!parts.length&&<p>{missingMuscles?'Muscle details are unavailable.':'No matched muscle groups in these periods yet.'}</p>}
    {!!parts.length&&<p>Primary muscle only. Lower counts can reflect your programme or rest days.</p>}
    {!!unmapped&&<p>{unmapped} sets could not be matched to a muscle group.</p>}
    <Link to="/workout/analytics">Training analytics →</Link>
  </section>;
}

function Nutrition({data,dates}){
  const status={empty:'No entries',complete:'Complete',future:'Upcoming',partial:'In progress'};
  return <section className="wr-box">
    <div className="wr-tag">Food diary</div>
    {!data?<p>Food records are unavailable. Your training totals are unchanged.</p>:<>
      <h2>{data.complete} of {data.days} days complete</h2>
      <div className="wr-days">{data.marks.map((mark,i)=><div key={dates[i]} title={status[mark]} aria-label={label(dates[i])+' · '+status[mark]}>
        {weekdays[i]}<span className={mark}>{mark==='complete'?'✓':mark==='partial'?'◐':'–'}</span>
      </div>)}</div>
      <p>{data.average==null?'Mark a fully logged day complete to see an average.':<>Average <b>{data.average.toLocaleString()} kcal</b> per completed day.</>} {data.marks.includes('partial')?'Half circles mark unfinished days.':''}</p>
    </>}
    <Link to="/bank?section=diary">Food diary →</Link>
  </section>;
}

export function ReportBody({report:r}){
  const a=r.recommendation;
  return <>
    <Highlights report={r}/>
    <section className="wr-action">
      <div className="wr-tag">One focus for {r.period.previous?'this':'next'} week</div>
      <h2>{a.title}</h2><p>{a.body}</p><Link to={a.to}>{a.action} →</Link>
    </section>
    <Link className="wr-coach" to="/workout/partners">Check in with a training partner →</Link>
    <Link className="wr-coach" to="/workout/reviews">Monthly &amp; annual reviews →</Link>
    <Link className="wr-coach" to="/workout/patterns">Explore your training patterns →</Link>
    <div className="wr-grid">
      <Strength matches={r.matches} records={r.records}/>
      <Muscles {...r}/>
      <Nutrition data={r.nutrition} dates={r.period.dates}/>
    </div>
    <details className="wr-box"><summary>How we count your progress</summary>
      <p>We compare {range(r.period.start,r.period.end)} with {range(r.period.priorStart,r.period.priorEnd)} in your local time. The programme counts each planned workout once. The session total also includes freestyle and repeats.</p>
      <p>Only completed working sets count. We compare the best rep count at the heaviest weight logged in both periods for the same exercise. A weight PR beats an earlier week’s best recorded load. First entries, assisted movements and separate left/right logs don’t qualify for these lift comparisons.</p>
      <p>Food averages use only days with entries that you marked complete. No meal targets or workout changes are applied by this report.</p>
    </details>
    <Link className="wr-coach" to="/coach?checkin=1">Open Coach’s rolling 7-day check-in →</Link>
  </>;
}

export default function WeeklyReport(){
  const {profile}=useAuth();
  const [search,setSearch]=useSearchParams();
  const [today,setToday]=useState(dayKey);
  const [retry,setRetry]=useState(0);
  const [result,setResult]=useState(null);
  const userId=profile?.id,previous=search.get('week')==='last';
  const scope=[userId,previous,today,retry].join('/');
  useEffect(()=>{
    const timer=setInterval(()=>setToday(dayKey()),60000);
    return ()=>clearInterval(timer);
  },[]);
  useEffect(()=>{
    if(!userId)return;
    let cancelled=false;
    getReport(reportPeriod(today,previous),userId,()=>cancelled)
      .then(report=>{if(!cancelled)setResult({scope,report});})
      .catch(()=>{if(!cancelled)setResult({scope,error:true});});
    return ()=>{cancelled=true;};
  },[userId,today,previous,scope]);
  const report=result?.scope===scope?result.report:null;
  return <TabShell title="Weekly progress" active="workout" showKicker={false}>
    <div className="wr">
      <div className="wr-nav"><Link to="/workout">← Workouts</Link><span className="wr-tag">GymIQ Premium</span></div>
      <h1>Weekly progress</h1>
      <div className="wr-switch" role="group" aria-label="Reporting week">
        <button type="button" aria-pressed={!previous} onClick={()=>setSearch({})}>This week</button>
        <button type="button" aria-pressed={previous} onClick={()=>setSearch({week:'last'})}>Last week</button>
      </div>
      {result?.scope!==scope?<p role="status">Preparing your weekly report…</p>:result.error?
        <p role="alert">We couldn’t refresh this report. <button className="btn" onClick={()=>setRetry(r=>r+1)}>Try again</button></p>:
        <><ReportBody report={report}/>{(report.missingWeek||report.missingMuscles||!report.nutrition)&&<button className="btn btn-ghost" onClick={()=>setRetry(r=>r+1)}>Refresh report</button>}</>}
    </div>
  </TabShell>;
}
