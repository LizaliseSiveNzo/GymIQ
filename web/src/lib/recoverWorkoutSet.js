import {formatSessionTime} from './sessionClock.js';

export function savedWorkoutSeconds(storage,userId,logId){
 try{
  const value=JSON.parse(storage.getItem(`gymiq_timing_${userId}_${logId}`));
  if(![1,2].includes(value?.version)||!Number.isFinite(value.elapsedMs)||value.elapsedMs<0||value.elapsedMs>604800000)return null;
  // Do not extrapolate a running clock after another device finished.
  return Math.floor(value.elapsedMs/1000);
 }catch{return null;}
}
export const describeSet=(row)=>`${row.weight??0} kg × ${row.reps??'—'} reps${row.reps_left!=null?` · left ${row.weight_left??0} kg × ${row.reps_left}`:''}`;
export const describeDuration=seconds=>formatSessionTime(seconds);

export async function loadSetRecovery(client,entry){
 const row=entry.payload;
 const [workout,sets]=await Promise.all([
  client.from('workout_logs').select('id,client_id,log_date,created_at,completed_at,cancelled_at,duration_sec').eq('id',row.log_id).eq('client_id',entry.userId).maybeSingle(),
  client.from('logged_sets').select('id,exercise_name,programme_exercise_id,set_number,weight,reps,weight_left,reps_left').eq('log_id',row.log_id).eq('client_id',entry.userId).eq('exercise_name',row.exercise_name).order('set_number'),
 ]);
 if(workout.error||sets.error)throw Error('Could not load this workout. Please reconnect and try again.');
 if(!workout.data||workout.data.cancelled_at)throw Error('This workout is cancelled or unavailable. The set remains on this device.');
 if(!workout.data.completed_at)throw Error('This workout is still active. Use Sync now to save the set.');
 const relevant=(sets.data||[]).filter(set=>(set.programme_exercise_id||null)===(row.programme_exercise_id||null));
 return {workout:workout.data,sets:relevant,collision:relevant.some(set=>set.set_number===row.set_number&&set.id!==entry.id)};
}
