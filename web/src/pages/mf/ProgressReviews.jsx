import {useEffect,useState,useMemo} from 'react';
import {Link} from 'react-router-dom';
import TabShell from '../../shell/TabShell.jsx';
import {useAuth} from '../../context/AuthContext.jsx';
import {dayKey,addDays} from '../../../../supabase/functions/_shared/workoutWeek.js';
import {sceneStyle} from '../../lib/scenes.js';
import {loadExerciseProgress} from '../../lib/loadExerciseProgress.js';
import {count,label,moveMonth,sessionsForReview,review} from '../../lib/progressReviews.js';
import {Editor} from './Achievements.jsx';
import './progressReviews.css';

function Calendar({r,today}){
  const [picked,setPicked]=useState([...r.days.keys()].at(-1));
  const entry=r.days.get(picked);
  const offset=(new Date(r.start+'T12:00:00').getDay()+6)%7;
  return <section className="rv-box">
    <div className="rv-line"><h2>Training days</h2><small><i/> Workout</small></div>
    <div className="rv-grid">
      {['M','T','W','T','F','S','S'].map((l,i)=><small key={i}>{l}</small>)}
      {Array.from({length:offset},(_,i)=><span key={i}/>)}
      {Array.from({length:Number(r.last.slice(-2))},(_,i)=>{
        const day=addDays(r.start,i);
        return r.days.has(day)?<button key={day} aria-label={label(day)} aria-pressed={day===picked}
          onClick={()=>setPicked(day)}>{i+1}</button>:<span key={day} className={day>today?'rv-future':''}>{i+1}</span>;
      })}
    </div>
    {entry&&<div className="rv-day" aria-live="polite">
      <b>{label(picked,{weekday:'short',day:'numeric',month:'short'})} · {count(entry.sets,'set')}</b>
      <p>{[...entry.names].join(' · ')}</p>
    </div>}
  </section>;
}

function Year({r,today,open}){
  const peak=Math.max(...r.months);
  return <section className="rv-box">
    <div className="rv-line"><h2>Workouts by month</h2><small>{r.months.filter(Boolean).length} active</small></div>
    <div className="rv-bars">{r.months.map((n,i)=>{
      const month=moveMonth(r.start,i);
      return <button key={month} onClick={()=>open(month)} disabled={month>today}
        aria-label={label(month,{month:'long'})+', '+count(n,'workout')}>
        <b>{month<=today?n:''}</b><span style={{height:(n/peak*106+4)+'px'}} className={n===peak?'rv-peak':''}/>
        {label(month,{month:'narrow'})}
      </button>;
    })}</div>
    <p>Choose a month to see its training days.</p>
  </section>;
}

function Highlights({r,share}){
  const [all,setAll]=useState(false);
  return <div className="rv-high">
    {r.milestone&&<button className="rv-milestone" onClick={()=>share(r.milestone)}>
      <small>Lifetime milestone · {r.milestone.date}</small>
      <strong>{r.milestone.title}</strong><span>Share milestone ↗</span>
    </button>}
    <section className="rv-box">
      <h2>{r.records.length?'New weight bests':'Most active day'}</h2>
      {r.records.length?<>
        {r.records.slice(0,all?undefined:3).map((m,i)=><div className="rv-lift" key={i}>
          <div><b>{m.name}</b><p>{label(m.day)} · was {m.was} kg</p></div><strong>{m.kg} kg</strong>
        </div>)}
        {r.records.length>3&&<button className="rv-more" onClick={()=>setAll(!all)}>{all?'Show less':'See all '+r.records.length+' bests'}</button>}
      </>:<p>{[...r.days].sort((a,b)=>b[1].sets-a[1].sets).slice(0,1).map(([d,v])=>
        'You logged '+count(v.sets,'working set')+' on '+label(d)+' across '+count(v.names.size,'exercise')+'.')}</p>}
    </section>
    <Link to="/coach/adaptive">Plan your next session with Coach →</Link>
  </div>;
}

export function ReviewView({history,now}){
  const today=dayKey(new Date(now));
  const [date,setDate]=useState(today),[annual,setAnnual]=useState(false),[sharing,setSharing]=useState(null);
  function share(card){
    setSharing(card);
    window.scrollTo(0,0);
  }
  const logs=useMemo(()=>sessionsForReview(history,now),[history,now]);
  const r=useMemo(()=>review(logs,date,annual,today),[logs,date,annual,today]);
  const first=logs[0]?.day||today;
  const delta=r.total-r.previousTotal;
  function change(newDate,year){
    setDate(newDate);setAnnual(year);window.scrollTo(0,0);
  }
  if(sharing)return <div className="ac">
    <div className="ac-head"><h1>{sharing.label}</h1><button onClick={()=>share(null)}>← Back to review</button></div>
    <Editor card={sharing} review/>
  </div>;
  return <div className="rv">
    <div className="rv-line"><Link to="/workout">← Workouts</Link><small className="rv-premium">GymIQ Premium</small></div>
    <div className="rv-switch" role="group" aria-label="Review period">
      <button aria-pressed={!annual} onClick={()=>setAnnual(false)}>Monthly</button>
      <button aria-pressed={annual} onClick={()=>setAnnual(true)}>Annual</button>
    </div>
    <div className="rv-line rv-dates">
      <button disabled={r.start<=first} aria-label="Previous period" onClick={()=>setDate(r.previous)}>‹</button>
      <h1 aria-live="polite">{r.heading}</h1>
      <button disabled={r.next>today} aria-label="Next period" onClick={()=>setDate(r.next)}>›</button>
    </div>
    <section className="rv-banner">
      <div className="rv-photo" style={sceneStyle(r.card.scene)}>
        <small>{annual?'Year':'Month'} {r.partial?'so far · '+label(today):'in review'}</small>
        <strong>{r.total?r.card.title:'No workouts yet'}</strong>
        {r.total>0&&<button onClick={()=>share(r.card)}>Share review ↗</button>}
      </div>
      {r.total>0&&<div className="rv-stats">
        <div><b>{r.days.size}</b>Training days</div><div><b>{r.sets}</b>Working sets</div><div><b>{r.exercises}</b>Exercises</div>
      </div>}
    </section>
    {r.total>0?<><div className="rv-compare">{r.previousTotal?
      <><b>{delta?Math.abs(delta)+(delta>0?' more':' fewer'):'No change'}</b> · {count(r.previousTotal,'workout')} from {r.comparison}</>:
      'No workouts logged for comparison · '+r.comparison}</div>
      <div className="rv-columns">
        {annual?<Year r={r} today={today} open={d=>change(d,false)}/>:<Calendar key={r.start} r={r} today={today}/>}
        <Highlights key={'high-'+r.start} r={r} share={share}/>
      </div></>:<section className="rv-box"><h2>{logs.length?'No working sets here':'Start your first review'}</h2>
        <p>Finish a workout with recorded working sets to see your training days, milestones and personal bests.</p>
        {logs.length?<button className="rv-more" onClick={()=>setDate(logs.at(-1).day)}>View latest workout period →</button>:<Link to="/workout">Go to workouts →</Link>}
      </section>}
    <details><summary>How your review works</summary>
      <p>Each finished workout with recorded working sets counts once. Warm-ups and manual entries without sets are left out. Current periods compare dates through today with the same calendar cutoff in the previous period, capped at month end.</p>
      <p>Weight bests beat your heaviest earlier lift before this period. They exclude assisted and split-side exercises. Share cards only show totals and dates.</p>
    </details>
  </div>;
}

export default function ProgressReviews(){
  const {profile}=useAuth(),user=profile?.id;
  const [data,setData]=useState(null),[retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!user)return;
    let cancelled=false;
    loadExerciseProgress(()=>cancelled).then(history=>{
      if(!cancelled)setData({user,history,now:Date.now()});
    }).catch(()=>{if(!cancelled)setData({user,error:true});});
    return ()=>{cancelled=true;};
  },[user,retry]);
  return <TabShell title="Progress reviews" active="workout" showKicker={false}>
    {!user||data?.user!==user?<p role="status">Preparing your review…</p>:data.error?
      <p role="alert">Couldn’t load your history. <button className="btn" onClick={()=>{setData(null);setRetry(retry+1);}}>Try again</button></p>:
      <ReviewView key={user} history={data.history} now={data.now}/>}
  </TabShell>;
}
