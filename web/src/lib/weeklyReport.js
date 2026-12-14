import {addDays,dayKey,weekStart} from '../../../supabase/functions/_shared/workoutWeek.js';
import {buildTrainingAnalytics} from './trainingAnalytics.js';

export function reportPeriod(today,previous=false) {
  const start=addDays(weekStart(today),previous?-7:0);
  const dates=Array.from({length:7},(_,i)=>addDays(start,i));
  const end=previous?dates[6]:today;
  return {start,end,dates,previous,priorStart:addDays(start,-7),priorEnd:addDays(end,-7)};
}

function foodStats(days,{start,end,dates}) {
  if(!Array.isArray(days))return null;
  const observed=dates.filter(day=>day<=end);
  const rows=days.filter(d=>d.day>=start && d.day<=end);
  if(!observed.every(day=>rows.some(r=>r.day===day)))return null;
  const complete=rows.filter(d=>d.complete===true && Number(d.entries)>0);
  const values=complete.filter(d=>d.kcal!=null && Number.isFinite(Number(d.kcal)));
  return {
    days:observed.length,complete:complete.length,
    average:values.length && values.length===complete.length
      ? Math.round(values.reduce((sum,d)=>sum+Number(d.kcal),0)/values.length) : null,
    marks:dates.map(day=>{
      const row=rows.find(d=>d.day===day);
      return day>end?'future':!(row.entries>0)?'empty':row.complete?'complete':'partial';
    }),
  };
}

// Compare actual working sets at a common load. Do not combine weight from
// one side with repetitions from the other, or treat assistance as load.
function liftSummary(groups,{start,end,priorStart,priorEnd},now) {
  const records=[],matches=[];
  for(const group of groups) {
    if(!group.exerciseId || /assist/i.test(group.name))continue;
    const before=new Map(),during=new Map();
    let bestBefore=0,best=0,bestReps=0;
    for(const row of group.sets) {
      const stamp=Date.parse(row.completed_at),kg=Number(row.weight),reps=Number(row.reps);
      if(!Number.isFinite(stamp)||stamp>now||!Number.isFinite(kg)||kg<=0||!Number.isInteger(reps)||reps<=0||
        row.reps_left!=null||row.completed===false||row.set_type==='warmup'||row.cancelled_at||row.excluded)continue;
      const date=dayKey(new Date(stamp));
      if(date<start)bestBefore=Math.max(bestBefore,kg);
      const range=date>=start&&date<=end?during:date>=priorStart&&date<=priorEnd?before:null;
      if(!range)continue;
      range.set(kg,Math.max(range.get(kg)||0,reps));
      if(range===during && (kg>best||kg===best&&reps>bestReps)){best=kg;bestReps=reps;}
    }
    if(bestBefore>0 && best>bestBefore)records.push({id:group.exerciseId,name:group.name,best,bestReps,bestBefore});
    const load=[...during.keys()].filter(kg=>before.has(kg)).sort((a,b)=>b-a)[0];
    if(load)matches.push({id:group.exerciseId,name:group.name,load,from:before.get(load),to:during.get(load)});
  }
  matches.sort((a,b)=>(b.to-b.from)-(a.to-a.from));
  return {records,matches};
}

export function weeklyReport({period,week,history,catalogue,muscles,food,now=Date.now()}) {
  const {start,end,priorStart,priorEnd}=period;
  const rows=history.flatMap(g=>g.sets);
  const analytics=buildTrainingAnalytics(rows,catalogue,muscles,{start,end,now});
  const prior=buildTrainingAnalytics(rows,catalogue,muscles,{start:priorStart,end:priorEnd,now});
  const previous=new Map(prior.bodyParts.map(m=>[m.id,m.primary]));
  const parts=analytics.bodyParts.filter(m=>m.primary||previous.get(m.id))
    .map(m=>({...m,prior:previous.get(m.id)||0}));
  const plan=week?.days||[];
  const completed=plan.filter(d=>week.statuses?.[d.id]?.complete).length;
  const sessions=week?.sessions?.filter(s=>s.day>=start&&s.day<=end);
  const logged=sessions?.length??analytics.sessions;
  const {matches,records}=liftSummary(history,period,now);
  const nutrition=foodStats(food,period);
  const focus=!analytics.unmapped&&parts.find(p=>p.primary===0&&p.prior>0);
  const pending=plan.find(d=>!week.statuses?.[d.id]?.complete);
  const nextWeek=!period.previous;
  const planner=nextWeek?'/workout?plan=next':'/workout?plan=current';
  const action=nextWeek?'Plan next week':'Plan this week';
  let recommendation;
  if(!logged)recommendation={title:'Choose one day to train',body:'Start with a session that fits your calendar. Your first completed sets will give you a baseline.',to:plan.length?planner:'/workout',action:plan.length?action:'Open workouts'};
  else if(pending)recommendation={title:'Make room for '+(pending.name||'your next session'),body:completed+' of '+plan.length+' planned workouts logged. Give this session a spot in the coming week if it still fits your goals.',to:planner,action};
  else if(focus)recommendation={title:'Check your '+focus.name.toLowerCase()+' work',body:'No primary sets here, compared with '+focus.prior+' in the previous period. Check whether that matches your goals before changing your plan.',to:plan.length?planner:'/workout/analytics',action:plan.length?action:'Review training'};
  else if(nutrition&&nutrition.complete<nutrition.days/2)recommendation={title:'Finish one food diary day',body:'Mark your next fully logged day complete so it counts towards your food averages.',action:'Open food diary',to:'/bank?section=diary'};
  else if(plan.length)recommendation={title:'Keep your training rhythm',body:'You finished all '+plan.length+' planned workouts. Check the week ahead and move any session that no longer fits.',action,to:planner};
  else recommendation={title:'Repeat one lift',body:'Use the same exercise and compare your recorded reps at the same weight next time.',action:'View exercise records',to:'/workout/stats'};
  return {period,logged,goal:plan.length,completed,manual:sessions?.filter(s=>s.manual).length||0,
    sets:analytics.totalSets,priorSets:prior.totalSets,unmapped:analytics.unmapped,
    parts,records,matches,nutrition,recommendation};
}
