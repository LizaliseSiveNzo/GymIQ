import {dayKey,addDays} from '../../../supabase/functions/_shared/workoutWeek.js';

export const count=(n,word)=>n+' '+word+(n===1?'':'s');
export const label=(d,options={day:'numeric',month:'short',year:'numeric'})=>
  new Date(d+'T12:00:00').toLocaleDateString('en-GB',options);
export function moveMonth(d,offset){
  return dayKey(new Date(Number(d.slice(0,4)),Number(d.slice(5,7))-1+offset,1,12));
}
export function period(date,annual,today){
  const start=annual?date.slice(0,4)+'-01-01':date.slice(0,7)+'-01';
  const months=annual?12:1;
  const previous=moveMonth(start,-months),next=moveMonth(start,months);
  const last=addDays(next,-1),partial=today<next;
  const end=partial?today:last;
  // Match the calendar cutoff, including February in either kind of year.
  const prevMonth=annual?previous.slice(0,4)+end.slice(4,7):previous.slice(0,7);
  const limit=addDays(moveMonth(prevMonth,1),-1);
  const cutoff=prevMonth+end.slice(7);
  const previousEnd=partial?(cutoff<limit?cutoff:limit):addDays(start,-1);
  return {start,end,last,partial,previous,next,previousEnd};
}

export function sessionsForReview(history,now){
  const logs=new Map(),seen=new Set();
  for(const g of history){
    for(const r of g.sets){
      const time=Date.parse(r.completed_at);
      if(!r.log_id||!Number.isFinite(time)||time>now||r.cancelled_at||r.excluded||
        r.completed===false||r.set_type==='warmup'||!(r.reps>0||r.reps_left>0)||seen.has(r.id))continue;
      if(r.id)seen.add(r.id);
      const day=dayKey(new Date(time));
      const session=logs.get(r.log_id)||{day,sets:0,moves:new Map()};
      if(day>session.day)session.day=day;
      session.sets++;
      const move=session.moves.get(g.key)||{name:g.name,kg:0};
      const kg=Number(r.weight);
      if(g.exerciseId&&g.name&&!/assist/i.test(g.name)&&r.reps_left==null&&r.weight_left==null&&
        Number.isFinite(kg)&&kg>move.kg&&r.reps>0)move.kg=kg;
      session.moves.set(g.key,move);
      logs.set(r.log_id,session);
    }
  }
  return Array.from(logs.values()).sort((a,b)=>a.day.localeCompare(b.day));
}

export function review(logs,date,annual,today){
  const p=period(date,annual,today),days=new Map(),months=Array(12).fill(0);
  const before=new Map(),best=new Map(),moves=new Set();
  let total=0,previous=0,sets=0,lifetime=0,mark;
  for(const log of logs){
    if(log.day>p.end)break;
    lifetime++;
    if(log.day<p.start){
      if(log.day>=p.previous&&log.day<=p.previousEnd)previous++;
      for(const [id,m] of log.moves)before.set(id,Math.max(before.get(id)||0,m.kg));
      continue;
    }
    if([1,5,10,25,50].includes(lifetime)||lifetime%50===0)mark={n:lifetime,day:log.day};
    total++;
    months[Number(log.day.slice(5,7))-1]++;
    sets+=log.sets;
    const day=days.get(log.day)||{total:0,sets:0,names:new Set()};
    day.total++;
    day.sets+=log.sets;
    for(const [id,m] of log.moves){
      moves.add(id);
      day.names.add(m.name);
      const was=before.get(id);
      if(was&&m.kg>was&&m.kg>(best.get(id)?.kg||0))best.set(id,{...m,was,day:log.day});
    }
    days.set(log.day,day);
  }
  const scene=annual?'cardio':'full',title=count(total,'workout');
  const heading=annual?p.start.slice(0,4):label(p.start,{month:'long',year:'numeric'});
  const range=(start,end)=>label(start,{day:'numeric',month:'short'})+' – '+label(end);
  const dates=range(p.start,p.end);
  const active=count(days.size,'training day'),work=count(sets,'working set');
  const card={label:annual?'Annual review':'Monthly review',title,scene,name:work,
    detail:active+' · '+count(moves.size,'exercise'),date:dates,
    caption:dates+'\nI logged '+title+' across '+active+' on GymIQ. That’s '+work+'.'};
  const milestone=mark&&{label:'Training milestone',title:mark.n===1?'First session':count(mark.n,'workout'),
    scene,name:'Logged on GymIQ',date:label(mark.day),detail:'My training journey since '+label(logs[0].day),
    caption:'I logged '+(mark.n===1?'my first workout':count(mark.n,'workout'))+' on GymIQ.'};
  return {...p,heading,days,months,total,previousTotal:previous,sets,exercises:moves.size,
    records:[...best.values()].sort((a,b)=>b.day.localeCompare(a.day)),card,milestone,
    comparison:range(p.previous,p.previousEnd)};
}
