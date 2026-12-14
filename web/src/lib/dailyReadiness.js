import {readView,saveView,removeView} from './deviceCache.js';
import {dayKey} from '../../../supabase/functions/_shared/workoutWeek.js';

export const signals=[
  {key:'energy',title:'Energy',options:['Low','Steady','High']},
  {key:'soreness',title:'Muscle soreness',options:['None','Mild','Strong']},
  {key:'motivation',title:'Motivation',options:['Low','Steady','High']},
];
const cacheKey='daily-readiness';
const valid=answers=>signals.every(({key,options})=>options.includes(answers?.[key]));

// These are suggestions for the existing workout prompt, never a recovery
// measurement. Low motivation alone doesn't mean tired or sore.
export function readinessGuide(answers){
  if(!valid(answers))return null;
  const {energy,soreness,motivation}=answers;
  const lowDrive=motivation==='Low';
  if(soreness!=='None')return {value:'sore',label:'Sore',title:'Flag soreness for Coach',
    reason:'You noted '+soreness.toLowerCase()+' soreness. Confirm Sore to pause increases for this workout.'};
  if(energy==='Low')return {value:'tired',label:'Tired',title:'Keep your targets flexible',
    reason:'Low energy today. Confirm Tired to pause increases for this workout.'};
  if(lowDrive)return {value:null,label:'Decide later',title:'Start with a preview',
    reason:'Low motivation today. Preview your workout and decide when you start.'};
  return {value:'ready',label:'Ready',title:'Review your planned session',
    reason:energy+' energy, no soreness. Confirm Ready to see your usual Coach suggestions.'};
}

export function readCheckIn(user,date=dayKey()){
  if(!user)return null;
  const saved=readView(user,cacheKey);
  if(!saved)return null;
  if(saved.data?.date!==date||!valid(saved.data?.answers)){
    if(date===dayKey())removeView(user,cacheKey);
    return null;
  }
  return saved.data.answers;
}
export function saveCheckIn(user,date,answers){
  if(!user||date!==dayKey()||!valid(answers))return false;
  const clean=Object.fromEntries(signals.map(({key})=>[key,answers[key]]));
  saveView(user,cacheKey,{date,answers:clean});
  const stored=readCheckIn(user,date);
  return signals.every(({key})=>clean[key]===stored?.[key]);
}
export function clearCheckIn(user){
  if(!user)return false;
  removeView(user,cacheKey);
  return !readView(user,cacheKey);
}
