import {addDays,weekStart} from '../../../supabase/functions/_shared/workoutWeek.js';

const label=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const validGoal=n=>Number.isInteger(n)&&n>=1&&n<=7;
const days=n=>n===1?'1 day':n+' days';

export function partnerWeek(week,today){
  const start=weekStart(today);
  if(!week||week.week_start!==start||!Array.isArray(week.sessions))throw Error('Missing week');
  const dates=Array.from({length:7},(_,i)=>addDays(start,i));
  const logged=new Set(week.sessions.map(s=>s.day).filter(d=>dates.includes(d)&&d<=today));
  return {start,dates,logged,total:logged.size,elapsed:dates.indexOf(today)+1,
    range:label(start)+' – '+label(dates[6]),offline:!!week.fromDevice};
}

export function preferences(value,week){
  const trainer=value?.role==='Trainer';
  const name=typeof value?.name==='string'?value.name.trim().slice(0,24):'';
  const progress=value?.progress;
  return {role:trainer?'Trainer':'Friend',name,goal:validGoal(value?.goal)?value.goal:3,
    target:validGoal(value?.target)?value.target:3,start:week.start,
    progress:!trainer&&name&&value?.start===week.start&&Number.isInteger(progress)&&progress>=0&&progress<=week.elapsed?progress:null};
}

// Share only the text shown in the composer. Aliases, workout dates, log IDs,
// exercise details, other people's progress and account data stay out.
export function partnerMessage(week,settings,kind,includeGoal){
  const trainer=settings.role==='Trainer';
  const intro=kind==='invite'?(trainer?'Could we check in on my training each week?':'Want to be training partners this week?'):
    'I’ve trained on '+days(week.total)+' this week.';
  const goal=includeGoal?'My goal is '+days(settings.goal)+' this week.':'';
  const request=trainer?'What would you suggest for my next session?':
    kind==='invite'?'Let’s each pick a goal and check in on Sunday.':'How’s your week going?';
  return [intro,goal,request,'GymIQ · '+week.range+'\nhttps://www.gym-iq.co.za'].filter(Boolean).join('\n\n');
}
