import {dayKey,weekStart,addDays} from '../../../supabase/functions/_shared/workoutWeek.js';
import {isWorkout} from './trainingSchedule.js';

export const dayNames=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export const ratingNames={easy:'Too easy',right:'About right',hard:'Too hard'};
export const dateText=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
export function windowFor(today,weeks){
  const monday=weekStart(today);
  return {start:addDays(monday,-7*weeks),end:addDays(monday,-1)};
}
const weekday=d=>(new Date(d+'T12:00:00').getDay()+6)%7;

// Resolve each date against the pattern then in effect. A saved programme
// day may occur twice in a revised week. Never credit a log twice.
function movesFor(plan,logs,start,weeks){
  if(!plan)return [];
  const versions=[...plan.versions].sort((a,b)=>b.starts_on.localeCompare(a.starts_on));
  const groups=new Map();
  for(let w=0;w<weeks;w++){
    const monday=addDays(start,w*7),used=new Set();
    const slots=dayNames.map((_,i)=>{
      const date=addDays(monday,i);
      const id=versions.find(v=>v.starts_on<=date)?.slots?.[i];
      const day=plan.days.find(d=>d.id===id&&(!d.effective_from||d.effective_from<=date));
      if(!day||!isWorkout(id)||plan.rest.some(r=>r.rest_date===date))return null;
      return {date,i,id,name:day.name||day.label||'Workout'};
    }).filter(Boolean);
    const weekLogs=logs.filter(l=>weekStart(l.day)===monday);
    for(const slot of slots){
      if(slots.filter(s=>s.id===slot.id).length!==1)continue;
      const same=weekLogs.filter(l=>l.day_id===slot.id&&!used.has(l.id));
      const match=same.find(l=>l.day===slot.date)||(same.length===1?same[0]:null);
      if(match)used.add(match.id);
      const key=slot.id+'/'+slot.i;
      if(!groups.has(key))groups.set(key,{...slot,dates:[]});
      groups.get(key).dates.push({planned:slot.date,actual:match?.day||null,log:match?.id});
    }
  }
  const results=[];
  for(const g of groups.values()){
    const counts=dayNames.map((_,i)=>g.dates.filter(d=>d.actual&&weekday(d.actual)===i).length);
    const n=Math.max(...counts),to=counts.indexOf(n);
    if(to!==g.i&&n>=3&&n/g.dates.length>=.6)results.push({...g,n,to});
  }
  return results.sort((a,b)=>b.n-a.n);
}

// Compare the best reps at the heaviest working load on each date. Use a
// consecutive run from the latest day, so a heavier day breaks the series.
function liftsFor(history,ratings,start,end){
  const lifts=[];
  const feedback=new Map((ratings||[]).map(f=>[f.log_id+'/'+f.exercise_key,f.effort]));
  for(const group of history){
    if(!group.exerciseId||!group.name||/assist/i.test(group.name))continue;
    const byDay=new Map();
    for(const row of group.sets){
      const day=dayKey(new Date(row.completed_at));
      if(day<start||day>end)continue;
      const kg=Number(row.weight),reps=Number(row.reps);
      const current=byDay.get(day);
      if(row.reps_left!=null||!Number.isFinite(kg)||kg<=0||!Number.isInteger(reps)||reps<=0){
        byDay.set(day,null);
        continue;
      }
      if(current===null||current&&(kg<current.kg||kg===current.kg&&reps<=current.reps))continue;
      const effort=feedback.get(row.log_id+'/'+group.exerciseId);
      byDay.set(day,{day,kg,reps,log:row.log_id,effort:Object.hasOwn(ratingNames,effort)?effort:null});
    }
    const points=[];
    for(const day of [...byDay.keys()].sort().reverse()){
      const p=byDay.get(day);
      if(!p||points.length&&points[0].kg!==p.kg)break;
      points.unshift(p);
    }
    if(points.length<3)continue;
    const last=points.at(-1);
    let same=0;
    for(const p of [...points].reverse()){
      if(p.reps!==last.reps)break;
      same++;
    }
    const rated=points.filter(p=>p.effort);
    lifts.push({id:group.exerciseId,name:group.name,kg:last.kg,points,same,
      delta:last.reps-points[0].reps,rated,hard:rated.filter(p=>p.effort==='hard').length});
  }
  return lifts.sort((a,b)=>Number(b.same>=3)-Number(a.same>=3)||b.points.length-a.points.length||a.name.localeCompare(b.name));
}

export function trainingPatterns({today,weeks,history,plan,ratings}){
  const {start,end}=windowFor(today,weeks);
  const sessions=new Map();
  for(const g of history)for(const row of g.sets){
    const stamp=Date.parse(row.completed_at);
    if(!Number.isFinite(stamp))continue;
    const day=dayKey(new Date(stamp));
    if(day>=start&&day<=end)sessions.set(row.log_id,day);
  }
  const logs=[...sessions].map(([id,day])=>({id,day,day_id:plan?.ids.get(id)}));
  const days=dayNames.map((name,i)=>{
    const dates=Array.from({length:weeks},(_,j)=>addDays(start,j*7+i)).filter(d=>logs.some(l=>l.day===d));
    return {name,dates};
  });
  const best=[...days].sort((a,b)=>b.dates.length-a.dates.length)[0];
  const consistent=best.dates.length>=Math.max(3,weeks*.6)?best:null;
  const moves=movesFor(plan,logs,start,weeks);
  const lifts=liftsFor(history,ratings,start,end);
  return {start,end,weeks,days,consistent,moves,lifts,count:logs.length,
    activeWeeks:new Set(logs.map(l=>weekStart(l.day))).size,
    missingPlan:!plan,missingRatings:!ratings,hasProgramme:!!plan?.days.length};
}
