import {progressKey,setDescription} from './exerciseProgress.js';
import {exerciseBrief,focusExercise} from './dailyOverview.js';
import {resolveSchedule} from './trainingSchedule.js';
import {workoutScene} from './scenes.js';

export const dateLabel=day=>new Date(day+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'});
export function recapSummary(log){
  const groups=new Map(),seen=new Set();
  let volume=0,sets=0;
  for(const row of log.sets||[]){
    if(row.completed===false||row.set_type==='warmup'||row.excluded||row.cancelled_at||
      !(Number(row.reps)>0||Number(row.reps_left)>0)||seen.has(row.id))continue;
    if(row.id)seen.add(row.id);
    const key=progressKey(row);
    if(!groups.has(key))groups.set(key,{key,name:row.exercise_name||'Exercise',exerciseId:row.exercise_id,rows:[]});
    groups.get(key).rows.push(row);
    volume+=(Number(row.weight)||0)*(Number(row.reps)||0)+(Number(row.weight_left)||0)*(Number(row.reps_left)||0);
    sets++;
  }
  const lifts=[...groups.values()];
  for(const lift of lifts)lift.rows.sort((a,b)=>a.set_number-b.set_number);
  const name=log.programme_days?.name||'Freestyle workout';
  const scene=workoutScene({name},lifts.map(l=>({name:l.name,target_sets:l.rows.length})));
  const seconds=Number(log.duration_sec);
  const duration=seconds>=60?Math.floor(seconds/60)+' min':seconds>0?seconds+' sec':'—';
  return {name,scene,lifts,volume:Math.round(volume),sets,duration};
}

export function nextSession(data,rows,today){
  const {days=[],statuses={},exercises=[],programme,week_start:week}=data;
  if(!programme||!days.length)return {title:'Build your programme',text:'Choose your training days and equipment to plan your next session.',to:'/onboarding?new=1',action:'Set up training'};
  if(days.every(d=>statuses[d.id]?.complete))return {title:'Programme complete',text:'All planned workouts for this week are logged.',to:'/workout/report',action:'Review my week',plan:'next'};
  const result=resolveSchedule({rows,days,week,today,marked:data.rest_dates,statuses,fallback:data.next_day});
  const next=days.find(d=>d.id===result.next&&!statuses[d.id]?.complete);
  if(!next)return {title:'Choose your next day',text:'No upcoming session has a confirmed date this week.',to:'/workout?plan=current',action:'Review schedule'};
  const n=exercises.filter(e=>e.day_id===next.id&&!e.optional).length;
  return {
    title:next.name||next.label||'Workout',
    date:result.nextDate?dateLabel(result.nextDate):'Flexible date',
    text:[n?n+(n===1?' exercise':' exercises'):'',programme.session_minutes>0?programme.session_minutes+' min planned':''].filter(Boolean).join(' · '),
    to:'/workout/day/'+next.id,action:'Preview workout',plan:'current',
  };
}

export function describeSets(rows){
  const load=Number(rows[0]?.weight)||0;
  if(rows.every(r=>r.reps_left==null&&(Number(r.weight)||0)===load))
    return (load?load+' kg':'Bodyweight')+' × '+rows.map(r=>r.reps).join(', ');
  return rows.map(setDescription).join('  ·  ');
}

export function comparison(lift,log,history){
  if(!history)return 'Comparison unavailable';
  const group=history.find(g=>g.key===lift.key);
  if(!group||group.last.id!==log.id)return 'Saved sets';
  const prior=group.sessions[1];
  if(!prior)return 'Baseline saved';
  if(Date.parse(prior.date)>=Date.parse(log.completed_at))return 'Saved sets';
  if(!lift.exerciseId||/assist/i.test(lift.name)||[...lift.rows,...prior.sets].some(r=>r.reps_left!=null))
    return 'See individual sets in history';
  const best=rows=>{
    const reps=new Map();
    for(const r of rows){
      const kg=Number(r.weight),n=Number(r.reps);
      if(kg>0&&Number.isFinite(kg)&&Number.isInteger(n)&&n>0)reps.set(kg,Math.max(reps.get(kg)||0,n));
    }
    return reps;
  };
  const before=best(prior.sets),after=best(lift.rows);
  const kg=[...after.keys()].filter(k=>before.has(k)).sort((a,b)=>b-a)[0];
  if(!kg)return 'No matching weight last time';
  const diff=after.get(kg)-before.get(kg);
  const change=diff===0?'Same best set':Math.abs(diff)+(Math.abs(diff)===1?' rep':' reps')+(diff>0?' more':' fewer');
  return change+' at '+kg+' kg · best set '+before.get(kg)+' → '+after.get(kg);
}

// Only preview the same one-rep step the existing coach can offer.
// Do not apply it to a target, a plan or a completed workout.
export function nextLift(lift,log,history,exercise,effort,now=Date.now()){
  if(!effort)return 'Rate this exercise to help GymIQ plan the next time you do it.';
  if(effort==='hard')return 'You marked this too hard. Review the load next time you do this exercise.';
  if(!history||!exercise||exercise.optional||!lift.exerciseId||exercise.exercise_id!==lift.exerciseId||
    lift.rows.some(s=>s.programme_exercise_id!==exercise.id)||/assist/i.test(lift.name)||
    !Number(exercise.target_sets)||!/^\d+\s*-\s*\d+$/.test(exercise.target_reps||''))return 'Your rating is saved for the next time you do this exercise.';
  const item=focusExercise(exercise);
  if(!item||history.find(g=>g.key===lift.key)?.last.id!==log.id)return 'Review your latest sets in exercise records.';
  const brief=exerciseBrief(item,history,[{log_id:log.id,exercise_key:lift.key,effort}],now);
  if(!brief.target||!brief.target.some((n,i)=>n>brief.last[i])||
    brief.target.some((n,i)=>n>brief.last[i]+1))return 'Your sets and effort are saved. Review them with Coach when you repeat this lift.';
  return 'If you feel ready next time, try '+brief.weight+' kg × '+brief.target.join(', ')+'. That stays within your '+item.scheme.repMin+'–'+item.scheme.repMax+' rep range.';
}
