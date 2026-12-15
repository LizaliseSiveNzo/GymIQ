import {trainingScene} from '../../lib/scenes.js';
import {useEffect,useState} from 'react';
import {Link,useSearchParams,useNavigate} from 'react-router-dom';
import TabShell from '../../shell/TabShell.jsx';
import {useAuth} from '../../context/AuthContext.jsx';
import {loadWorkoutWeek,savedWorkoutWeek,weekStart,dayKey,addDays,calendarWeekDays,workoutDayTitle} from '../../lib/workoutWeek.js';
import {offlineWeek,readView} from '../../lib/deviceCache.js';
import PhoneSummary from '../../components/ui/PhoneSummary.jsx';
import DailyOverview from './DailyOverview.jsx';
import {resolveSchedule,weekdays} from '../../lib/trainingSchedule.js';
import WeekPlanner,{useTrainingSchedule} from './WeekPlanner.jsx';
import './workoutWeek.css';
import './trainingOverview.css';
import useMembership from '../../hooks/useMembership.js';
import PremiumPaywall from '../../components/ui/PremiumPaywall.jsx';
import MorningDrills from '../../components/ui/MorningDrills.jsx';
import PastWorkoutDialog from '../../components/ui/PastWorkoutDialog.jsx';
const dateLabel=day=>new Date(`${day}T12:00:00`).toLocaleDateString(undefined,{day:'numeric',month:'short'});
const displayName=day=>workoutDayTitle(day).split(' · ').slice(day.label?1:0).join(' · ') || workoutDayTitle(day);
const statusNames={workout:'Workout completed',planned_rest:'Rest marked',rest_or_missed:'Rest / missed · no workout logged',today:'Today',upcoming:'Upcoming',not_started:'Before programme started',unknown:'Not confirmed offline',in_progress:'Workout in progress'};
export function TrainingCalendar({days,today,slots=[],workouts=[],onPlan}){
 return <div className="training-dates" aria-label="Days of the week">{days.map(({date,status},i)=>{
  const workout=workouts.find(d=>d.id===slots[i]);
  const active=status==='workout'||status==='in_progress';
  const label=date+': '+statusNames[status]+(workout&&!active?' · '+workoutDayTitle(workout):'');
  const Tag=onPlan?'button':'div';
  return <Tag key={date} className={status} aria-current={date===today?'date':undefined} title={label}
    aria-label={label+(onPlan?' · Edit weekly plan':'')} onClick={onPlan?()=>onPlan(i):undefined}>
    <span>{weekdays[i]}</span><b>{Number(date.slice(-2))}</b>
    {status==='workout'?<i>✓</i>:status==='planned_rest'?<i>R</i>:workout&&!active?<i>{(workout.label||workout.name).slice(0,2)}</i>:null}
  </Tag>
 })}</div>;
}

function ProgressDial({completed,goal}){
 const progress=goal?Math.min(100,Math.round(completed/goal*100)):0;
 return <div className="training-dial" role="progressbar" aria-label="Weekly workouts completed" aria-valuemin={0} aria-valuemax={goal||1} aria-valuenow={Math.min(completed,goal)}>
  <svg viewBox="0 0 110 110" aria-hidden="true" fill="none">
   <circle cx="55" cy="55" r="52" stroke="#a8bf98" strokeWidth="3" pathLength="60" strokeDasharray=".22 .78"/>
   <circle cx="55" cy="55" r="51" stroke="#759567" strokeWidth="6" pathLength="12" strokeDasharray=".06 .94"/>
   <circle cx="55" cy="55" r="44" stroke="#e4edd8" strokeWidth="7"/>
   <circle className="training-arc" cx="55" cy="55" r="44" pathLength="100" stroke="#366d36" strokeWidth="7" strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100-progress}/>
   <circle cx="55" cy="11" r="4" fill="#eaff92" stroke="#315d2e" strokeWidth="1.8" transform={`rotate(${3.6*progress} 55 55)`}/>
  </svg>
  <b>{progress}<small>%</small></b>
 </div>
}

export function TrainingWeekOverview({today,past,calendarDays,days,completed,restDays,restTarget,hasOverview,onPlan,plan,saved}){
 return <section className="training-week-overview" aria-label="Weekly training overview">
   <div className="training-overview-heading"><h2>{past?'Week in review':'Your training'}</h2>
    {onPlan&&<button className="edit-plan" onClick={()=>onPlan()}>{saved?'Edit week':'Plan week'}</button>}
   </div>
   <TrainingCalendar days={calendarDays} today={today} slots={plan?.slots} workouts={days} onPlan={onPlan}/>
   {hasOverview ? <div className="training-counts daily-rest-counts"><span><b>{restDays}</b>Rest / missed</span><span><b>{restTarget}</b>Planned rest days</span></div> : <div className="training-metrics">
    <ProgressDial completed={completed} goal={days.length}/>
    <div><span className="training-eyebrow">Weekly progress</span>
     <strong>{completed} of {days.length} workouts done</strong>
     <div className="training-counts"><span><b>{restDays}</b>Rest / missed</span><span><b>{restTarget}</b>Planned rest days</span></div>
    </div>
   </div>}
  </section>;
}
function ProgrammeWorkoutTab({premium=false}){
 const {profile}=useAuth();
 const [today,setToday]=useState(dayKey()),[data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const [planner,setPlanner]=useState(null),[notice,setNotice]=useState('');
 const [retroDay,setRetroDay]=useState(null);
 const [plannedRestDate,setPlannedRestDate]=useState('');
 const [search,setSearch]=useSearchParams();
  const navigate=useNavigate();
 const week=search.get('week')||weekStart(today);
 const setWeek=value=>{setNotice('');setSearch(value===weekStart(dayKey())?{}:{week:value});};
 const current=weekStart(today),past=week<current;
 useEffect(()=>{const id=setInterval(()=>setToday(dayKey()),30000);return()=>clearInterval(id);},[]);
 useEffect(()=>{if(!profile?.id||profile.demo)return;let active=true;
 const load=()=>{setBusy(true);setError('');const saved=savedWorkoutWeek(profile.id,week);setData(saved?offlineWeek(saved.data):null);
 loadWorkoutWeek({week,userId:profile.id}).then(d=>{if(active)setData(d);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});};
 load();window.addEventListener('online',load);window.addEventListener('gymiq-coach-updated',load);
 return()=>{active=false;window.removeEventListener('online',load);window.removeEventListener('gymiq-coach-updated',load);};},[profile?.id,week,retry,today]);
  useEffect(()=>{if(data?.unfinished&&!past&&!data.fromDevice&&(premium||!data.unfinished.day_id)){navigate(`/workout/session/${data.unfinished.day_id||'free'}?resume=${data.unfinished.id}`,{replace:true});}},[data?.unfinished,past,premium]);
 async function rest(taken=true,rest_date){if(busy)return;setBusy(true);setError('');try{setData(await loadWorkoutWeek({programmeId:data.programme.id,week,action:'rest',taken,rest_date}));}catch(e){setError(e.message);}finally{setBusy(false);}}
 const programme=premium?data?.programme:null,days=premium?(data?.days||[]):[],extras=premium?(data?.extras||[]):[],statuses=premium?(data?.statuses||{}):{},sessions=data?.sessions||[];
 const completed=days.filter(d=>statuses[d.id]?.complete).length;
 const trainingDates=new Set(sessions.map(s=>s.day));
 const programmeStart=data?.history_start||(data?.programme?.created_at?dayKey(new Date(data.programme.created_at)):null);
 const pendingDates=data?.pending_dates|| (data?.unfinished?.created_at?[dayKey(new Date(data.unfinished.created_at))]:[]);
 const schedule=useTrainingSchedule(profile?.id,programme?.id,week,data?.fromDevice,retry);
 const plan=resolveSchedule({rows:schedule.rows,days,week,today,marked:data?.rest_dates,statuses,fallback:data?.next_day});
 const canPlan=!past&&programme&&schedule.ready&&data.can_write&&!data.fromDevice&&!busy;
 const openPlanner=(focusDay,initialNext=false)=>{setNotice('');setPlanner({focusDay,initialNext});};
 const requestedPlan=search.get('plan');
 useEffect(()=>{
  if(!canPlan||week!==current||!['next','current'].includes(requestedPlan))return;
  setPlanner({initialNext:requestedPlan==='next'});
  const params=new URLSearchParams(search);
  params.delete('plan');
  setSearch(params,{replace:true});
 },[canPlan,week,current,requestedPlan,search,setSearch]);
 const calendarDays=data?.week_start===week?calendarWeekDays({week,today,trainingDates,restDates:plan.restDates,programmeStart,verified:!data?.fromDevice,pendingDates}):[];
 const elapsedRestDays=calendarDays.filter(d=>d.date<today&&['rest_or_missed','planned_rest'].includes(d.status));
 const availableRestDates=calendarDays.filter(({date,status})=>date>=today&&!['workout','planned_rest','in_progress'].includes(status)).map(({date})=>date);
 const selectedRestDate=availableRestDates.includes(plannedRestDate)?plannedRestDate:availableRestDates[0];
 const isLoaded=data?.week_start===week;
 const showDaily=isLoaded&&week===current&&!data.fromDevice&&!data.unfinished&&(!programme||schedule.ready);
 const scene=isLoaded&&!past ? trainingScene({days,exercises:data.exercises,sessions,plan,today}) : null;
 return <TabShell active="workout" title="Your training" scene={showDaily?undefined:scene}>
  <div className="training-page">
  {showDaily&&<DailyOverview key={profile.id} today={today} userId={profile.id} name={profile.name} scene={scene}
    days={days} sessions={sessions} plan={plan} completed={completed} exercises={data.exercises} extras={extras}
    premium={premium} minutes={programme?.session_minutes} displayName={displayName}
    dial={days.length>0?<ProgressDial completed={completed} goal={days.length}/>:null}/>}
  <nav className="workout-week-nav" aria-label="Training week"><button className="btn btn-ghost week-arrow" aria-label="Previous week" disabled={busy||!data?.first_week||week<=data.first_week} onClick={()=>setWeek(addDays(week,-7))}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m0 0 6-6m-6 6 6 6"/></svg></button><div><strong>{past?'Previous week':'This week'}</strong><span>{dateLabel(week)} – {dateLabel(addDays(week,6))}</span></div><button className="btn btn-ghost week-arrow" aria-label="Next week" disabled={busy||(!past&&!canPlan)} onClick={()=>past?setWeek(addDays(week,7)):openPlanner(null,true)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m0 0-6-6m6 6-6 6"/></svg></button></nav>
  {past&&<button className="btn btn-secondary training-return-week" disabled={busy} onClick={()=>setWeek(current)}>Return to this week</button>}
  {showDaily&&<PhoneSummary key={profile.id} user={profile.id}/>}
  {!showDaily&&!premium&&!past&&<Link className="btn btn-primary workout-next-button" to="/workout/session/free">Start freestyle workout</Link>}
  {error&&<p className="inline-error" role="alert">{error} <button className="btn btn-ghost" onClick={()=>setRetry(n=>n+1)}>Try again</button>{!isLoaded&&readView(profile?.id,'last-training-week')?.data?.week_start&&<Link className="btn btn-secondary" to={`/workout?week=${readView(profile.id,'last-training-week').data.week_start}`}>Open last saved week</Link>}</p>}
  {busy&&!isLoaded&&<div className="mf-card" role="status">Loading your training week…</div>}
  {data?.fromDevice&&<p className="mf-card" role="status">Showing your saved training week. Connect to refresh progress and start or resume a session.</p>}
  {isLoaded&&<>
   {premium&&[current,addDays(current,-7)].includes(week)&&!data.fromDevice&&
     <Link className="wr-entry" to={past?'/workout/report?week=last':'/workout/report'}>Weekly progress <small>Premium ↗</small></Link>}
   {programme?<>
    <TrainingWeekOverview today={today} past={past} calendarDays={calendarDays} days={days} completed={completed} restDays={elapsedRestDays.length} restTarget={schedule.rows.some(r=>r.starts_on<=today)?plan.restDates.length:data.rest_target} hasOverview={showDaily}
      plan={plan} saved={schedule.rows.length>0} onPlan={canPlan?openPlanner:null}/>
    {schedule.error&&<p role="alert">Couldn’t refresh the weekly plan. <button className="btn btn-ghost" onClick={schedule.reload}>Retry</button></p>}
    {notice&&<p className="subtle" role="status">{notice}</p>}
    {planner&&canPlan&&<WeekPlanner {...planner} days={days} week={week} today={today} schedule={schedule} marked={data.rest_dates||[]}
      onClose={message=>{setPlanner(null);setNotice(message||'');}}/>}
    {data.unfinished&&!past&&<section className="mf-card"><h3>Continue your workout</h3><p className="subtle">Your unfinished session is saved and paused.</p>{!data.fromDevice&&<Link className="btn btn-secondary" to={`/workout/session/${data.unfinished.day_id||'free'}?resume=${data.unfinished.id}`}>Return to session →</Link>}</section>}
    <section className="training-workouts"><div className="training-section-heading"><div><span className="training-eyebrow">YOUR PROGRAMME</span><h2>Workouts</h2></div>{past&&<span>Week in review</span>}</div>
    <div className="workout-week-list">{days.map(d=>{const list=(data.exercises||[]).filter(e=>e.day_id===d.id),status=statuses[d.id]||{},weekday=weekdays[plan.slots.indexOf(d.id)],extra=extras.filter(e=>e.day_id===d.id);return <Link key={d.id} to={`/workout/day/${d.id}?week=${week}`} className={`workout-week-day is-${status.status||'planned'}${!past&&d.id===plan.next?' is-next':''}`} aria-label={`${workoutDayTitle(d)}, ${status.complete?'completed':status.status==='missed'?'missed':'planned'}`}><span className="workout-week-icon">{status.complete?'✓':status.status==='missed'?'!':d.label||d.name[0]}</span><span className="workout-week-copy"><b>{displayName(d)}</b><span className="subtle">{weekday&&!status.complete?weekday+' · ':''}{status.complete?`Completed · ${status.performed?.length||0}/${list.length} exercises performed`:status.status==='missed'?`Missed · ${list.length} exercises`:`${list.length} exercises · ${list.slice(0,2).map(e=>e.name).join(', ')}${list.length>2?'…':''}`}</span></span>{extra.length>0&&<span className="badge badge-neutral">+{extra.length} optional</span>}<span className="workout-week-arrow" aria-hidden="true">›</span></Link>;})}</div></section>
    <section className="workout-rest-card"><div className="training-section-heading"><div><h2>Rest / missed days</h2></div><span>{elapsedRestDays.length} this week</span></div>
    {data.fromDevice&&<p className="subtle">Connect to confirm your training days.</p>}
    <div className="workout-week-list">{elapsedRestDays.map(({date,status})=><div key={date} className="workout-rest-row"><span aria-hidden="true">–</span><div><strong>{dateLabel(date)}</strong><small>{status==='planned_rest'?'Rest marked':'Rest / missed · no workout logged'}</small></div><button type="button" className="btn btn-ghost" disabled={busy||!data.can_log_past||!!data.fromDevice} onClick={()=>setRetroDay(date)}>Add workout</button></div>)}</div>
    {!elapsedRestDays.length&&!data.fromDevice&&<p className="subtle">No rest / missed days so far this week.</p>}
    {!past&&<details className="workout-rest-options"><summary>Plan a rest day</summary>{canPlan&&<button className="btn btn-secondary" onClick={()=>openPlanner()}>Edit repeating rest days</button>}{(data.rest_dates||[]).map(date=><div key={date} className="workout-rest-row"><span aria-hidden="true">R</span><div><strong>{dateLabel(date)}</strong><small>Rest marked</small></div><button className="btn btn-ghost" disabled={busy||!data.can_write} onClick={()=>rest(false,date)}>Undo</button></div>)}{trainingDates.has(today)&&<p className="subtle">A workout is already logged today. You can plan a later rest day.</p>}{data.rest_remaining>0&&availableRestDates.length>0&&<div className="workout-rest-planner"><label htmlFor="rest-date">Rest day</label><select id="rest-date" value={selectedRestDate} disabled={busy||!data.can_write} onChange={event=>setPlannedRestDate(event.target.value)}>{availableRestDates.map(date=><option key={date} value={date}>{date===today?'Today':dateLabel(date)}</option>)}</select><button className="btn btn-secondary" disabled={busy||!data.can_write} onClick={()=>rest(true,selectedRestDate)}>Rest just this once</button></div>}{data.rest_target>0&&data.rest_remaining===0&&<p className="subtle">Your planned rest days are already marked.</p>}{!data.rest_target&&<p className="subtle">No rest days are planned in this programme.</p>}</details>}</section>
   </>:<><section className="training-week-overview"><div className="training-overview-heading"><div><h2>{past?'Week in review':'Your training'}</h2></div></div><TrainingCalendar days={calendarDays} today={today}/>{!showDaily&&premium&&!past&&!data.fromDevice&&<Link className="btn btn-primary workout-next-button" to="/workout/session/free">Start freestyle workout</Link>}</section>
    <section className="workout-rest-card"><div className="training-section-heading"><div><h2>Rest / missed days</h2></div><span>{elapsedRestDays.length} this week</span></div>{data.fromDevice&&<p className="subtle">Connect to confirm your training days.</p>}<div className="workout-week-list">{elapsedRestDays.map(({date})=><div key={date} className="workout-rest-row"><span aria-hidden="true">–</span><div><strong>{dateLabel(date)}</strong><small>Rest / missed · no workout logged</small></div><button type="button" className="btn btn-ghost" disabled={busy||!data.can_log_past||!!data.fromDevice} onClick={()=>setRetroDay(date)}>Add workout</button></div>)}</div>{!elapsedRestDays.length&&!data.fromDevice&&<p className="subtle">No rest / missed days so far this week.</p>}</section>
    <section className="training-free-records"><h2>Keep building your progress</h2><p className="subtle">Find your saved records and workout history here.</p><div><Link className="btn btn-secondary" to="/workout/stats">Exercise records →</Link><Link className="btn btn-ghost" to="/workout/history">Workout history →</Link></div></section>{!premium&&<PremiumPaywall feature="personalised programmes"/>}{premium&&(!showDaily||trainingDates.has(today))&&<div className="training-free-records"><h2>No active programme yet</h2><p className="subtle">Build a programme around your goals, schedule and equipment.</p><div><Link className="btn btn-primary" to="/onboarding?new=1">Build my programme</Link></div></div>}</>}
  </>}
  <MorningDrills/>
  {retroDay&&<PastWorkoutDialog day={retroDay} onClose={()=>setRetroDay(null)} onSaved={()=>{setRetroDay(null);setRetry(n=>n+1);}}/>}
  </div>
 </TabShell>;
}

export default function WorkoutTab(){
 const {profile}=useAuth();const access=useMembership(profile?.id);
 if(access.checking&&!access.member)return <TabShell active="workout" title="Your training" showTitle><p role="status">Opening your training…</p></TabShell>;
 return <ProgrammeWorkoutTab key={profile?.id} premium={!!access.premium}/>;
}
