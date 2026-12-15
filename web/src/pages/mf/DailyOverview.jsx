import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../../lib/supabaseClient.js';
import {loadRecentExerciseProgress} from '../../lib/loadExerciseProgress.js';
import {coachKey} from '../../lib/progressionCoach.js';
import {dayOverview,exerciseBrief,focusExercise} from '../../lib/dailyOverview.js';
import {sceneStyle} from '../../lib/scenes.js';
import CanopyLight from '../../shell/CanopyLight.jsx';
import {WorkoutOption,useWorkoutOption} from '../../components/ui/WorkoutOption.jsx';
import './dailyOverview.css';

import {readinessGuide} from '../../lib/dailyReadiness.js';
import useReadiness from '../../hooks/useReadiness.js';

function ExerciseFocus({row,userId,guide}) {
  const [brief,setBrief]=useState(null);
  useEffect(()=>{
    let active=true;
    async function load() {
      const item=focusExercise(row);
      const progress=await loadRecentExerciseProgress(item);
      const last=progress.find(g=>g.key===coachKey(item))?.last;
      let feedback=[];
      if (active && last) {
        const result=await supabase.from('exercise_coach_feedback').select('log_id,exercise_key,effort')
          .eq('user_id',userId).eq('exercise_key',coachKey(item)).eq('log_id',last.id);
        if(result.error)throw result.error;
        feedback=result.data||[];
      }
      if(active)setBrief(exerciseBrief(item,progress,feedback));
    }
    setBrief(null);
    load().catch(()=>{if(active)setBrief({message:'Your history couldn’t load. You can still review your programme.'});});
    return ()=>{active=false;};
  },[row,userId]);
  const hold=guide&&guide.value!=='ready';
  const values=reps=><><b>{new Set(reps).size===1?reps[0]:reps.join(' / ')} {reps.every(n=>n===1)?'rep':'reps'}</b>
    <small>{reps.length} {reps.length===1?'set':'sets'} · {brief.weight} kg</small></>;
  return <div className="daily-focus">
    <div className="daily-label"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 17l7-7 4 4 9-9m-7 0h7v7"/></svg>First exercise</div>
    <h3>{row.name}</h3>
    <div aria-live="polite">
    {brief?.last && <div className="daily-numbers">
      <div><span>Last time</span>{values(brief.last)}</div>
      {!hold&&brief.target&&<><span aria-hidden="true">→</span><div><span>If you feel ready</span>{values(brief.target)}</div></>}
    </div>}
    <p>{hold?guide.reason:brief?.message || 'Checking your last session…'}</p>
    </div>
  </div>;
}

export default function DailyOverview({today,userId,name,days,plan,sessions,completed,exercises,extras=[],minutes,premium,dial,displayName,scene}) {
  const {answers}=useReadiness(userId);
  const guide=readinessGuide(answers);
  const info=dayOverview({today,days,plan,sessions,completed,premium});
  const next=days.find(day=>day.id===plan.next);
  const list=next ? (exercises||[]).filter(e=>e.day_id===next.id && !e.optional) : [];
  const focus=list[0]?.name ? list[0] : null;
  const [hour,setHour]=useState(()=>new Date().getHours());
  useEffect(()=>{
    const refresh=()=>setHour(new Date().getHours());
    const id=setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',refresh);};
  },[]);
  const greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
  const first=String(name||'').trim().split(/\s+/)[0];
  const showName=first && !first.includes('@') && first.length<=22;
  const training=info.state==='train';
  const reviewRows=next?[...list,...extras.filter(r=>r.day_id===next.id)]:[];
  const choice=useWorkoutOption(userId,training&&premium?next?.id:null,today,reviewRows,minutes);
  const selectedCount=choice.selected?choice.options.keep.length:choice.options?reviewRows.length:list.length;
  const estimate=choice.selected?choice.options.brief:choice.options?.full||minutes;
  const nextDate=plan.nextDate>today?new Date(plan.nextDate+'T12:00:00').toLocaleDateString('en-ZA',{weekday:'short',day:'numeric',month:'short'}):'';
  const art=info.state==='complete'?'mobility-falls':['rest','later','open'].includes(info.state)?'rest':scene;
  const showNext=next&&!training&&info.state!=='complete';
  const dayCount=new Set(sessions.map(s=>s.day)).size;
  const sub=days.length?completed+' of '+days.length+' workouts done this week':dayCount?dayCount+' training '+(dayCount===1?'day':'days')+' this week':'Your week starts here';
  return <section className="daily-overview" aria-label="Your daily overview">
    <div className="daily-hello">
      <div><h1>{greeting}{showName?', '+first:''}.</h1><p>{sub}</p></div>
      {dial}
    </div>
    <Link className="daily-readiness" to="/workout/readiness">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12h4l3-8 5 16 3-8h5"/></svg>
      <span>{guide?'Checked in · '+guide.label:'Daily check-in'}</span><b>{guide?'Review':'How do you feel?'} →</b>
    </Link>
    <div className="daily-panel">
      <div className="daily-photo" style={sceneStyle(art)}>
        <div className="daily-label">{training?(plan.nextDate===today?'Today’s workout':'Up next'):'Today'}</div>
        <h2>{training?displayName(next):info.title}</h2>
        {training&&<div className="daily-meta">{selectedCount} {selectedCount===1?'exercise':'exercises'}{estimate>0?' · '+estimate+' min':''}</div>}
      </div>
      <div className="daily-content">
        {choice.options?<WorkoutOption key={choice.options.signature+today} model={choice} answers={answers} to={info.to}/>:<>
        {training&&focus?<ExerciseFocus guide={guide} key={userId+':'+today+':'+focus.id} row={focus} userId={userId}/>:
          <div className="daily-focus">
            {showNext&&<><div className="daily-label">Up next{nextDate?' · '+nextDate:''}</div><h3>{displayName(next)}</h3></>}
            <p>{info.message||'Review your programme before starting.'}</p>
          </div>}
        <Link className="btn btn-primary workout-next-button" to={info.to}><CanopyLight/>{info.action}<span aria-hidden="true">→</span></Link></>}
        {!days.length && (premium || info.state==='logged')&&<Link className="daily-extra" to="/workout/session/free">Start freestyle workout</Link>}
      </div>
    </div>
  </section>;
}
