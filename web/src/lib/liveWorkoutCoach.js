import {previousFor} from './exerciseProgress.js';

export function currentWorkoutForCoach(state) {
  const item=state?.active;
  if(!item)return {status:'unavailable',message:'There is no current exercise.'};
  const previous=previousFor(state.progress||[],item);
  return {status:'ok',exercise:{name:item.name,exercise_id:item.exerciseId,sets:item.scheme.sets,rep_min:item.scheme.repMin,rep_max:item.scheme.repMax,rest_seconds:item.scheme.restSeconds,completed_sets:(state.done[item.key]||[]).length},last_session:previous?{weight_kg:previous.weight,reps:previous.reps}:null};
}

export function validateCoachSessionSwap(snapshot,latest,exercise,pending) {
  const item=snapshot?.active;
  if(!item||!exercise?.id)throw Error('Choose a replacement for the current exercise.');
  if(exercise.id===item.exerciseId)throw Error('That is already the current exercise.');
  if(!latest||latest.logId!==snapshot.logId||latest.active?.key!==item.key||latest.plan!==snapshot.plan)throw Error('Your workout changed. Please ask again.');
  if((latest.done[item.key]||[]).length||pending)throw Error('Remove logged sets or wait for pending sets before replacing this exercise.');
  if(latest.plan.some(row=>row.key!==item.key&&row.exerciseId===exercise.id))throw Error('That exercise is already in this workout.');
  if(latest.availableEquipment&&(exercise.equipment_ids||[]).some(id=>id!=='bodyweight'&&!latest.availableEquipment.includes(id)))throw Error('That exercise needs equipment not listed for your gym.');
  return item;
}

