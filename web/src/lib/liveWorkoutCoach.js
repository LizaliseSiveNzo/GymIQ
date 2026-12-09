import {previousFor} from './exerciseProgress.js';
import {numberedSets} from './sessionSets.js';

export function currentWorkoutForCoach(state) {
  const item=state?.active;
  if(!item&&state?.logId&&Array.isArray(state.plan))return {status:'ok',exercise:null,exercises:[],last_session:null,message:'This workout has no current exercise. You can add one.'};
  if(!item)return {status:'unavailable',message:'There is no current exercise.'};
  const previous=previousFor(state.progress||[],item);
  const describe=row=>({key:row.key,name:row.name,exercise_id:row.exerciseId,sets:row.scheme.sets,rep_min:row.scheme.repMin,rep_max:row.scheme.repMax,rest_seconds:row.scheme.restSeconds,completed_sets:(state.done[row.key]||[]).filter(s=>s.completed!==false&&s.set_type!=='warmup').length,logged_sets:(state.done[row.key]||[]).filter(s=>s.completed!==false).map(s=>({set_number:s.set_number,weight_kg:s.weight,reps:s.reps,weight_left_kg:s.weight_left,reps_left:s.reps_left,set_type:s.set_type||'normal'})),current:row.key===item.key});
  return {status:'ok',exercise:describe(item),exercises:(state.plan||[]).filter(row=>!(state.excludedKeys||[]).includes(row.key)).map(describe),last_session:previous?{weight_kg:previous.weight,reps:previous.reps}:null};
}

// Session-only edits never alter a previous workout or an already logged set.
export function buildCoachSessionPlan(state,args,exercise,pending=0) {
  if(!state?.logId||!Array.isArray(state.plan)||!args||typeof args!=='object')throw Error('There is no active workout to change.');
  if(pending)throw Error('Wait for your sets to finish saving before changing the workout.');
  const {action}=args;
  if(!['replace','add','remove','targets'].includes(action))throw Error('Choose a supported workout change.');
  const key=args.key||state.active?.key;
  const item=state.plan.find(row=>row.key===key&&!(state.excludedKeys||[]).includes(row.key));
  if(action!=='add'&&!item)throw Error('That exercise is not in the current workout.');
  const recorded=item?(state.done[item.key]||[]):[];
  if((action==='replace'||action==='remove')&&recorded.length)throw Error('This exercise has logged sets. Keep them or change another exercise.');
  if(action==='remove') {
    throw Error('Removing an exercise through the coach is not available during a workout. Use the workout controls instead.');
  }
  if(action==='replace'||action==='add') {
    if(!exercise?.id)throw Error('Choose an exercise from the library.');
    if(action==='replace'&&item.exerciseId===exercise.id)throw Error('That is already the selected exercise.');
    if(state.plan.some(row=>(action==='add'||row.key!==item?.key)&&row.exerciseId===exercise.id))throw Error('That exercise is already in this workout.');
    if(state.availableEquipment&&(exercise.equipment_ids||[]).some(id=>id!=='bodyweight'&&!state.availableEquipment.includes(id)))throw Error('That exercise needs equipment not listed for your gym.');
    if(action==='add'&&state.plan.length>=60)throw Error('This workout already has the maximum number of exercises.');
  }
  const base=action==='add'?{sets:3,repMin:8,repMax:12,rir:2,restSeconds:90}:item.scheme;
  const scheme={...base};
  for(const [field,prop,min,max] of [['sets','sets',1,12],['rep_min','repMin',1,1000],['rep_max','repMax',1,1000],['rest_seconds','restSeconds',15,600]]) {
    if(args[field]!==undefined&&args[field]!==null) {
      const n=args[field];if(!Number.isInteger(n)||n<min||n>max)throw Error(`Check ${field}: it must be between ${min} and ${max}.`);
      scheme[prop]=n;
    }
  }
  if(scheme.repMin>scheme.repMax)throw Error('The minimum reps cannot exceed the maximum reps.');
  if(action==='targets'&&args.sets==null&&args.rep_min==null&&args.rep_max==null&&args.rest_seconds==null)throw Error('Specify which target to change.');
  const highestCompleted=Math.max(0,...numberedSets(recorded).keys());
  if(action==='targets'&&args.sets!=null&&scheme.sets<highestCompleted)throw Error('The set target cannot be lower than the sets already logged.');
  let next;
  if(action==='targets')next={...item,scheme};
  else if(action==='replace')next={...item,key:item.peId?item.key:`nm_${exercise.name}`,exerciseId:exercise.id,name:exercise.name,laterality:exercise.laterality,equipmentIds:exercise.equipment_ids||[],replacesKey:item.key,originalName:item.originalName||item.name,scheme};
  else next={key:`nm_${exercise.name}`,peId:null,exerciseId:exercise.id,name:exercise.name,laterality:exercise.laterality,equipmentIds:exercise.equipment_ids||[],scheme};
  if(state.plan.some(row=>row.key===next.key&&(action==='add'||row.key!==item?.key)))throw Error('That exercise is already in this workout.');
  return {plan:action==='add'?[...state.plan,next]:state.plan.map(row=>row.key===item.key?next:row),item,next,description:action==='add'?`Added ${next.name} to this workout`:action==='replace'?`Replaced ${item.name} with ${next.name} in this workout`:`Updated targets for ${item.name} in this workout`};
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


