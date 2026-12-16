import {addDays,dayKey,weekStart} from '../../../supabase/functions/_shared/workoutWeek.js';
import {buildExerciseProgress} from './exerciseProgress.js';

export function validDay(value){
  return typeof value==='string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && addDays(value,0)===value;
}
export function historyWindow({period,day}={},today=dayKey()){
  if(day&&!validDay(day))throw Error('Use an exact date in YYYY-MM-DD format.');
  const monday=weekStart(today);
  let from,to=today;
  switch(period||(day?'day':'last_30')){
    case 'last_week':from=addDays(monday,-7);to=addDays(monday,-1);break;
    case 'this_week':from=monday;break;
    case 'last_7':from=addDays(today,-6);break;
    case 'last_30':from=addDays(today,-29);break;
    case 'day':from=to=day||today;break;
    case 'month':{
      from=(day||today).slice(0,7)+'-01';
      const next=new Date(from+'T12:00:00Z');
      next.setUTCMonth(next.getUTCMonth()+1);
      const end=addDays(next.toISOString().slice(0,10),-1);
      to=end>today?today:end;
      break;
    }
    default:throw Error('Choose a day, week or month.');
  }
  if(from>today)throw Error('Use the schedule for future dates.');
  return {from,to};
}

const clean=s=>String(s||'').trim().slice(0,110);
const words=s=>clean(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(Boolean);
const matches=(name,query)=>words(query).every(q=>words(name).some(w=>w.startsWith(q)));
const recorded=s=>s.completed===true&&s.set_type!=='warmup'&&(s.reps>0||s.reps_left>0);
export function completedSessions(logs){
  return logs.flatMap(log=>{
    if(!log.completed_at||log.cancelled_at)return [];
    const excluded=new Set(log.excluded_exercises||[]);
    const rows=(log.logged_sets||[]).filter(s=>recorded(s)&&!excluded.has(s.programme_exercise_id?'pe_'+s.programme_exercise_id:'nm_'+s.exercise_name))
      .map(s=>({...s,log_id:log.id,completed_at:log.completed_at}));
    const manual=log.note?.startsWith('GYMIQ_MANUAL_ACTIVITY:');
    if(!rows.length&&!manual)return [];
    const names=[...new Set(rows.map(s=>clean(s.exercise_name)))];
    return [{day:dayKey(new Date(log.completed_at)),workout:clean(log.programme_days?.name||log.programme_days?.label)||(manual?'Manual activity':'Unlabelled workout'),
      minutes:log.duration_sec>0&&log.duration_sec<=10800?Math.round(log.duration_sec/60):null,
      exercises:names,working_sets:rows.length,rows}];
  });
}
const perf=p=>p&&({date:dayKey(new Date(p.row.completed_at)),kg:p.weight,reps:p.reps,side:p.side});
const reps=s=>[s.weight,s.reps,...(s.reps_left!=null?[s.weight_left,s.reps_left]:[])];
function compare(g){
  const [a,b]=g.sessions;
  if(!b)return null;
  const differences=[];
  for(const s of a.sets){
    const p=b.sets.find(t=>t.set_number===s.set_number);
    if(!p)continue;
    for(const side of ['','_left']){
      const kg='weight'+side,r='reps'+side;
      if(s[kg]==null||s[kg]!==p[kg]||!(s[r]>0&&p[r]>0))continue;
      differences.push({set:s.set_number,side:side?'L':s.reps_left!=null?'R':undefined,kg:s[kg],previous_reps:p[r],latest_reps:s[r],delta:s[r]-p[r]});
    }
  }
  const example=differences.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0];
  return {exercise:g.name,previous:dayKey(new Date(b.date)),latest:dayKey(new Date(a.date)),matched_set:example,
    previous_sets:b.sets.length,latest_sets:a.sets.length};
}

export function trainingReport(sessions,range,args={}){
  const query=clean(args.query);
  const logs=sessions.filter(s=>s.day>=range.from&&s.day<=range.to);
  const groups=buildExerciseProgress(logs.flatMap(s=>s.rows));
  const selected=query?groups.filter(g=>matches(g.name,query)):groups;
  const relevant=query?logs.filter(l=>matches(l.workout,query)||l.exercises.some(n=>matches(n,query))):logs;
  const summary={...range,completed:logs.length,working_sets:logs.reduce((sum,s)=>sum+s.rows.length,0),
    sessions:relevant.map(({rows,...s})=>s)};
  if(query&&!relevant.length)return {...summary,no_match:true,available:[...new Set(logs.flatMap(l=>[l.workout,...l.exercises]))].slice(0,36)};
  if(args.details==='progress'||query){
    const comparable=selected.map(compare).filter(Boolean);
    summary.comparisons=comparable.slice(0,8);
    summary.more_comparisons=comparable.length>8;
  }
  if(query||args.details==='records'||args.period==='day'){
    const chosen=selected.length?selected:buildExerciseProgress(relevant.flatMap(s=>s.rows));
    summary.records=chosen.slice(0,10).map(g=>({exercise:g.name,heaviest:perf(g.bestWeight),most_reps:perf(g.bestReps)}));
    summary.more_records=chosen.length>10;
    if(query||relevant.length<=2){
      summary.set_format='kg, reps[, left kg, left reps]';
      summary.performed=relevant.slice(0,8).map(l=>({date:l.day,workout:l.workout,
        sets:l.exercises.filter(n=>!selected.length||!query||matches(n,query)).map(n=>({exercise:n,
          sets:l.rows.filter(s=>clean(s.exercise_name)===n).sort((a,b)=>a.set_number-b.set_number).map(reps)}))}));
      summary.more_sessions=relevant.length>8;
    }
  }
  return summary;
}

// Rich local detail for the owner's screen. This object never goes to Gemini.
export function monthlyView(sessions,range){
  const logs=sessions.filter(s=>s.day>=range.from&&s.day<=range.to);
  const summary=trainingReport(logs,range,{details:'progress'});
  return {...summary,sessions:logs.map(({rows,...session})=>({...session,logged:session.exercises.map(name=>({
    name,sets:rows.filter(s=>clean(s.exercise_name)===name).sort((a,b)=>a.set_number-b.set_number).map(reps)
  }))})),bests:buildExerciseProgress(logs.flatMap(s=>s.rows)).map(g=>({
    exercise:g.name,best:perf(g.bestWeight),most:perf(g.bestReps)
  }))};
}

export function lifetimeRecords(sessions,query){
  if(!words(query).length)return {error:'Name an exercise for a lifetime record.'};
  const groups=buildExerciseProgress(sessions.flatMap(s=>s.rows)).filter(g=>matches(g.name,query));
  return {scope:'all synced completed workouts',records:groups.slice(0,10).map(g=>({
    exercise:g.name,heaviest:perf(g.bestWeight),most_reps:perf(g.bestReps),appearances:g.sessions.length
  })),more:groups.length>10};
}

export function nutritionReport(rows,range){
  const days=rows.filter(d=>d.day>=range.from&&d.day<=range.to);
  const logged=days.filter(d=>d.entries>0),complete=logged.filter(d=>d.complete);
  const avg=xs=>xs.length?Math.round(xs.reduce((n,x)=>n+x.kcal,0)/xs.length):null;
  const paired=complete.filter(d=>d.target>0);
  // Compare logging coverage across two full windows, without filling gaps with zeroes.
  const recentStart=addDays(range.to,-6),previousStart=addDays(range.to,-13);
  const coverage=xs=>({days_logged:xs.length,average_logged_kcal_per_logged_day:avg(xs)});
  const weeks=range.from<=previousStart&&logged.some(d=>d.day>=previousStart)?{
    last_7:coverage(logged.filter(d=>d.day>=recentStart)),
    previous_7:coverage(logged.filter(d=>d.day>=previousStart&&d.day<recentStart))
  }:undefined;
  return {...range,food_entries:logged.reduce((n,d)=>n+d.entries,0),...coverage(logged),
    missing_days:days.length-logged.length,logging_by_week:weeks,
    days_complete:complete.length,average_complete_kcal:avg(complete),
    mean_vs_guide_kcal:avg(paired.map(d=>({kcal:d.kcal-d.target}))),days_with_guide:paired.length,
    recent_7_complete_average:avg(complete.filter(d=>d.day>=recentStart)),
    previous_7_complete_average:avg(complete.filter(d=>d.day>=previousStart&&d.day<recentStart)),
    format:'day, logged kcal, entries, marked complete, guide kcal. Logged averages include partial days and exclude blank days.',
    daily:logged.map(d=>[d.day,d.kcal,d.entries,!!d.complete,d.target])};
}
