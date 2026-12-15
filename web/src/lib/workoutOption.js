import {sessionExerciseKey} from './sessionSets.js';

// The only inputs to the shorter list are the prescribed rows in programme order.
// Health readings, check-in answers and programme writes never enter this calculation.
export const choiceKey='owner-workout-choice-v1';
export const runningKey='owner-running-choice-v1';
export const rowKey=r=>sessionExerciseKey(r.optional?null:r.id,r.name);
const identity=r=>[rowKey(r),r.exercise_id||null,r.name,Number(r.target_sets)||3];
export function workoutOptions(rows,minutes){
  const required=rows.filter(r=>!r.optional);
  if(required.length<3||required.some(r=>!r.id||!r.name||r.retired_on))return null;
  const keep=required.slice(0,Math.max(2,Math.round(required.length*0.6)));
  const skipped=rows.filter(r=>!keep.includes(r));
  const keys=rows.map(rowKey);
  if(new Set(keys).size!==keys.length)return null;
  const sets=list=>list.reduce((sum,r)=>sum+(Number(r.target_sets)||3),0);
  const full=Number(minutes)>0?Number(minutes):Math.max(10,Math.round(sets(rows)*3.5+5));
  const brief=Math.max(1,Math.min(full-1,5*Math.round(full*sets(keep)/sets(rows)/5)));
  return {keep,skipped,full,brief,sets:sets(keep),signature:JSON.stringify(rows.map(identity))};
}
export function matchesChoice(choice,options,day,date){
  return !!choice?.id&&!!options&&!!day&&choice.day===day&&choice.date===date&&choice.signature===options.signature;
}
export function sessionChoice({pending,running,ticket,day,date,log,items,resume,hasSets}){
  if(!day||!log?.id)return null;
  if(running?.log===log.id&&running.day===day&&Array.isArray(running.omit))return running;
  if(resume||Number(log.duration_sec)>0||!ticket||pending?.id!==ticket||hasSets||log.session_plan||log.excluded_exercises?.length)return null;
  const rows=items.map(x=>({id:x.peId,name:x.name,exercise_id:x.exerciseId,optional:x.optional,target_sets:x.scheme.sets}));
  const options=workoutOptions(rows);
  if(!matchesChoice(pending,options,day,date))return null;
  return {day,log:log.id,omit:options.skipped.map(rowKey)};
}
export function hiddenForSession(plan,omitted,done){
  return plan.filter(x=>omitted.includes(x.key)&&!done[x.key]?.length).map(x=>x.key);
}
