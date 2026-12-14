import {addDays,dayKey,weekStart} from '../../../supabase/functions/_shared/workoutWeek.js';
import {exerciseScene} from './scenes.js';
import {reportPeriod} from './weeklyReport.js';

const dateLabel=(d,monthOnly=false)=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',
  {day:monthOnly?undefined:'numeric',month:'short',year:'numeric'});
const range=(a,b)=>a===b?dateLabel(a):dateLabel(a).replace(/ \d{4}$/,'')+' – '+dateLabel(b);
const count=(n,label)=>n+' '+label+(n===1?'':'s');
const reps=n=>count(n,'rep');
const peak=rows=>rows.reduce((best,r)=>!best||r.kg>best.kg||(r.kg===best.kg&&r.reps>best.reps)?r:best,null);

// A real, dated working set is the smallest unit. Never pair sides, treat
// assistance as weight lifted or use an estimate to announce a record.
export function achievementCards(history,now=Date.now()){
  const today=dayKey(new Date(now)),month=today.slice(0,7)+'-01';
  const priorMonth=addDays(month,-1).slice(0,7)+'-01';
  const sets=[],records=[],gains=[],seen=new Set();
  for(const g of history){
    const lifts=[];
    for(const row of g.sets){
      const stamp=Date.parse(row.completed_at);
      if(!row.log_id||!Number.isFinite(stamp)||stamp>now||row.completed===false||
        row.cancelled_at||row.excluded||row.set_type==='warmup')continue;
      const day=dayKey(new Date(stamp)),kg=Number(row.weight),n=Number(row.reps);
      if(!(n>0||Number(row.reps_left)>0)||seen.has(row.id))continue;
      if(row.id)seen.add(row.id);
      sets.push({day,id:row.log_id});
      if(!g.exerciseId||!g.name||/assist/i.test(g.name)||row.reps_left!=null||
        !Number.isFinite(kg)||kg<=0||!Number.isInteger(n)||n<=0)continue;
      lifts.push({day,stamp,kg,reps:n});
    }
    if(!lifts.length)continue;
    const name=g.name,scene=exerciseScene(g)||'full';
    // Use the first session that achieved the maximum. Tying a best later
    // must not turn a first-session baseline into a new record.
    lifts.sort((a,b)=>a.stamp-b.stamp);
    const max=peak(lifts).kg;
    const first=lifts.find(r=>r.kg===max);
    const best=peak(lifts.filter(r=>r.stamp===first.stamp));
    const old=peak(lifts.filter(r=>r.stamp<first.stamp));
    if(old&&max>old.kg){
      records.push({type:'Record',label:'Personal record',name,scene,day:first.day,date:dateLabel(first.day),
        title:'New best',detail:reps(best.reps)+' at my heaviest weight',caption:'New weight record on '+name+'.',
        visible:{title:max+' kg',detail:reps(best.reps)+'  /  Previous best '+old.kg+' kg',
          caption:name+' personal best. '+max+' kg for '+reps(best.reps)+', up from '+old.kg+' kg.'}});
    }
    const previous=new Map(),current=new Map();
    for(const r of lifts){
      if(r.day<priorMonth)continue;
      const map=r.day<month?previous:current;
      map.set(r.kg,Math.max(map.get(r.kg)||0,r.reps));
    }
    const kg=[...current.keys()].filter(k=>previous.has(k)&&current.get(k)>previous.get(k)).sort((a,b)=>b-a)[0];
    if(kg){
      const from=previous.get(kg),to=current.get(kg);
      const comparison=from+' → '+reps(to);
      gains.push({type:'Month',label:'Monthly progress',scene,name,title:'+'+reps(to-from),
        date:dateLabel(priorMonth,true)+' → '+dateLabel(month,true),
        detail:comparison+' at the same weight',caption:name+' went from '+from+' to '+reps(to)+' at the same weight from '+dateLabel(priorMonth,true)+' to '+dateLabel(month,true)+'.',
        visible:{detail:comparison+' at '+kg+' kg',caption:name+' at '+kg+' kg. '+reps(from)+' in '+dateLabel(priorMonth,true)+', '+reps(to)+' in '+dateLabel(month,true)+'.'}});
    }
  }
  records.sort((a,b)=>b.day.localeCompare(a.day));
  const weeks=[];
  for(const previous of [false,true]){
    const {start,end}=reportPeriod(today,previous);
    const rows=sets.filter(s=>s.day>=start&&s.day<=end);
    if(!rows.length)continue;
    const workouts=count(new Set(rows.map(s=>s.id)).size,'workout');
    const volume=count(rows.length,'working set'),days=count(new Set(rows.map(s=>s.day)).size,'training day');
    weeks.push({type:'Week',label:'Training week',name:volume,title:workouts,scene:'full',
      date:range(start,end),previous,detail:days,caption:'My week in the gym. '+workouts+', '+volume+' across '+days+'.'});
  }
  const milestones=[],streaks=[];
  const logs=[...new Map(sets.map(s=>[s.id,s.day])).values()].sort();
  const n=logs.length;
  if(n){
    const mark=n>=100?Math.floor(n/50)*50:[50,25,10,5,1].find(m=>n>=m);
    milestones.push({type:'Milestone',label:'Training milestone',scene:'cardio',date:dateLabel(logs[mark-1]),
      title:mark===1?'First session':count(mark,'workout'),name:'Logged on GymIQ',detail:mark===1?'My training log starts here':'Since '+dateLabel(logs[0]),
      caption:mark===1?'My first workout is in the books.':'I logged my first '+mark+' workouts on GymIQ.'});
    const mondays=[...new Set(logs.map(d=>weekStart(d)))];
    let length=1,longest=1,end=0;
    for(let i=1;i<mondays.length;i++){
      length=addDays(mondays[i-1],7)===mondays[i]?length+1:1;
      if(length>=longest){longest=length;end=i;}
    }
    if(longest>=2){
      const start=mondays[end-longest+1],last=addDays(mondays[end],6);
      const dates=logs.filter(d=>d>=start&&d<=last);
      streaks.push({type:'Streak',label:'Consistency',title:longest+' weeks',name:'One week at a time',
        scene:'drills',date:range(dates[0],dates.at(-1)),detail:count(dates.length,'workout')+' across consecutive weeks',
        caption:'I trained '+longest+' weeks in a row and logged '+count(dates.length,'workout')+'.'});
    }
  }
  return [...records,...weeks,...gains,...milestones,...streaks];
}

// Whitelist the fields the renderer may see. Never include profile data,
// log IDs, private links, or the alternative caption in the shared object.
export function cardContent(card,showWeight=false){
  const {label,scene,name,title,detail,date,caption}=showWeight?{...card,...card.visible}:card;
  return {label,scene,name,title,detail,date,caption:caption+'\n\nhttps://www.gym-iq.co.za'};
}
