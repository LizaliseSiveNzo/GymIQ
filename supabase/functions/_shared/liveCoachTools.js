import {COACH_TOOLS,validateMeal} from './coach.js';
import {planMatchesDiet,SLOTS} from './nutrition/planner.js';

// These are the only additional account operations exposed to Live mode.
const day={type:'string',description:'The local date in YYYY-MM-DD format.'};
export const LIVE_ACCOUNT_TOOLS=[
 {type:'function',function:{name:'get_training_data',description:'Read the user’s current training programme and recent saved training progress. Use for questions about their workouts or personal records.'}},
 {type:'function',function:{name:'get_nutrition_data',description:'Read the user’s calorie guide, recent nutrition and weight history, and today’s meal plan.'}},
 {type:'function',function:{name:'get_food_diary',description:'List food entries logged for a specific local day, including identifiers. Use this before removing a particular food.',parameters:{type:'object',properties:{day},required:['day']}}},
 {type:'function',function:{name:'remove_logged_food',description:'Remove exactly one already-logged food entry after the user explicitly asks to remove it. First use get_food_diary and choose the exact entry_id and day. Ask the user when multiple entries match.',parameters:{type:'object',properties:{day,entry_id:{type:'string',description:'The exact entry ID returned by get_food_diary.'}},required:['day','entry_id']}}},
 {type:'function',function:{name:'replace_planned_meal',description:'Replace just one meal in today’s existing meal plan while keeping the other three unchanged. Use only after the user explicitly requests a change.',parameters:COACH_TOOLS.find(t=>t.function.name==='draft_meal').function.parameters}},
 {type:'function',function:{name:'change_workout_targets',description:'Change the sets, rep range or rest time of exactly one exercise in the active training programme, without changing past workouts. First call get_training_data and use the exact programme exercise id. If changing reps provide both rep_min and rep_max.',parameters:{type:'object',properties:{programme_exercise_id:{type:'string'},sets:{type:'integer'},rep_min:{type:'integer'},rep_max:{type:'integer'},rest_seconds:{type:'integer'}},required:['programme_exercise_id']}}},
 {type:'function',function:{name:'add_workout_exercise',description:'Add one library exercise to exactly one existing workout, keeping the rest of the programme and its history unchanged. Use only when explicitly asked. First call get_training_data; use the exact programme_day_id of the requested workout and exact exercise_id from the available library. Ask which workout or exercise if unclear.',parameters:{type:'object',properties:{programme_day_id:{type:'string'},exercise_id:{type:'string'},sets:{type:'integer'},rep_min:{type:'integer'},rep_max:{type:'integer'},rest_seconds:{type:'integer'}},required:['programme_day_id','exercise_id','sets','rep_min','rep_max','rest_seconds']}}},
 {type:'function',function:{name:'replace_workout_exercise',description:'Replace one specific exercise in one workout only; retain the rest of the programme and past history. Use only when explicitly requested. First call get_training_data to identify the exact programme_exercise_id and select an exact exercise_id from the available library. Provide sets, reps and rest for the replacement.',parameters:{type:'object',properties:{programme_exercise_id:{type:'string'},exercise_id:{type:'string'},sets:{type:'integer'},rep_min:{type:'integer'},rep_max:{type:'integer'},rest_seconds:{type:'integer'}},required:['programme_exercise_id','exercise_id','sets','rep_min','rep_max','rest_seconds']}}},
 {type:'function',function:{name:'remove_workout_exercise',description:'Remove one specific exercise from one workout only, preserving past workout records. Use only when explicitly requested. First call get_training_data and select the exact programme_exercise_id. Ask which exercise if unclear.',parameters:{type:'object',properties:{programme_exercise_id:{type:'string'}},required:['programme_exercise_id']}}},
 {type:'function',function:{name:'create_workout_day',description:'Add one new named workout day to the existing programme without replacing other workouts. Use only when explicitly requested. First call get_training_data for the exact active programme_id. Include the requested exercises from the available library, with sets, reps and rest; ask the user if the desired workout is unclear.',parameters:{type:'object',properties:{programme_id:{type:'string'},name:{type:'string'},exercises:{type:'array',items:{type:'object',properties:{exercise_id:{type:'string'},sets:{type:'integer'},rep_min:{type:'integer'},rep_max:{type:'integer'},rest_seconds:{type:'integer'}},required:['exercise_id','sets','rep_min','rep_max','rest_seconds']}}},required:['programme_id','name','exercises']}}},
 {type:'function',function:{name:'rename_workout_day',description:'Rename exactly one existing workout to reflect its training focus. Use only when explicitly requested. First call get_training_data to identify the exact programme_day_id. Pick 1–3 distinct focus areas; full body, upper body, lower body and cardio must stand alone. Ask which workout or focus if unclear. The name is proposed for confirmation.',parameters:{type:'object',properties:{programme_day_id:{type:'string'},focus_areas:{type:'array',items:{type:'string',enum:['Chest','Back','Shoulders','Arms','Biceps','Triceps','Legs','Glutes','Abs','Core','Full Body','Upper Body','Lower Body','Cardio']}}},required:['programme_day_id','focus_areas']}}},
];
export const LIVE_ACCOUNT_TOOL_NAMES=new Set(LIVE_ACCOUNT_TOOLS.map(t=>t.function.name));
export function canonicalWorkoutArgs(value){
 if(Array.isArray(value))return value.map(canonicalWorkoutArgs);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonicalWorkoutArgs(value[key])]));
 return value;
}
export const sameWorkoutRequest=(left,right)=>JSON.stringify(canonicalWorkoutArgs(left))===JSON.stringify(canonicalWorkoutArgs(right));
export function validLiveDay(day,today){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
 const value=Date.parse(`${day}T00:00:00Z`),end=Date.parse(`${today}T00:00:00Z`);
 return Number.isFinite(value)&&new Date(value).toISOString().slice(0,10)===day&&value<=end&&value>=end-366*86400000;
}
export function validLiveUuid(value){return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}

export function publicFoodEntry(row){return {entry_id:row.id,name:row.label||'Food',slot:row.meal_slot||null,kcal:Math.abs(Number(row.kcal)||0)};}

export function replacePlannedMeal(input,context,plan){
 const meals=Array.isArray(plan?.plan)?plan.plan:plan?.plan?.meals;
 if(!Array.isArray(meals)||meals.length!==SLOTS.length||!SLOTS.every(slot=>meals.filter(m=>m.slot===slot).length===1))throw Error('Save a complete meal plan before changing one meal.');
 if(!Number.isInteger(context.target)||context.target<1500||context.target>6000||Number(plan.target)!==context.target)throw Error('Your calorie guide changed. Rebuild the meal plan first.');
 const replacement=validateMeal(input,context);
 const updated=meals.map(meal=>meal.slot===replacement.slot?replacement:meal);
 if(!planMatchesDiet(updated,context.foods,context.diet,context.excludes))throw Error('This plan does not match your saved diet. Rebuild it first.');
 return {kind:'meal_plan',payload:{day:context.day,target:context.target,meals:updated}};
}

export function workoutTargetPatch(args,dayExercises){
 if(!validLiveUuid(args?.programme_exercise_id))throw Error('Choose a specific exercise from your current programme.');
 const allowed=['programme_exercise_id','sets','rep_min','rep_max','rest_seconds'];
 if(Object.keys(args).some(key=>!allowed.includes(key)))throw Error('Choose only sets, reps or rest time.');
 const exercise=dayExercises.find(item=>item.id===args.programme_exercise_id);
 if(!exercise)throw Error('Choose an exercise from your current programme.');
 const patch={};
 if(args.sets!==undefined){
  if(!Number.isInteger(args.sets)||args.sets<1||args.sets>4)throw Error('Use 1–4 sets for the exercise.');
  if(dayExercises.some(item=>!Number.isInteger(item.target_sets)||item.target_sets<1))throw Error('Your workout needs its existing set counts before it can be changed.');
  const current=dayExercises.reduce((sum,item)=>sum+item.target_sets,0), next=dayExercises.reduce((sum,item)=>sum+(item.id===exercise.id?args.sets:item.target_sets),0);
  if(next>24&&next>current)throw Error('Keep each workout to at most 24 working sets.');
  patch.target_sets=args.sets;
 }
 if(args.rep_min!==undefined||args.rep_max!==undefined){
  if(!Number.isInteger(args.rep_min)||!Number.isInteger(args.rep_max)||args.rep_min<5||args.rep_max>20||args.rep_min>args.rep_max)throw Error('Use a rep range from 5 to 20 and include both ends.');
  patch.rep_min=args.rep_min;patch.rep_max=args.rep_max;patch.target_reps=`${args.rep_min}-${args.rep_max}`;
 }
 if(args.rest_seconds!==undefined){if(!Number.isInteger(args.rest_seconds)||args.rest_seconds<45||args.rest_seconds>180)throw Error('Use 45–180 seconds of rest.');patch.rest_seconds=args.rest_seconds;}
 if(!Object.keys(patch).length)throw Error('Choose sets, reps or rest time to change.');
 return {exercise,patch};
}

export function workoutEditRequest(name,args,programme,context){
 if(name==='rename_workout_day'){
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!['programme_day_id','focus_areas'].includes(k)))throw Error('Choose only a workout and its focus areas.');
  const allowed=['Chest','Back','Shoulders','Arms','Biceps','Triceps','Legs','Glutes','Abs','Core','Full Body','Upper Body','Lower Body','Cardio'];
  const areas=args.focus_areas;
  if(!Array.isArray(areas)||areas.length<1||areas.length>3||areas.some(a=>!allowed.includes(a))||new Set(areas).size!==areas.length||areas.length>1&&areas.some(a=>['Full Body','Upper Body','Lower Body','Cardio'].includes(a)))throw Error('Choose one to three distinct training areas for the workout name.');
  const day=(programme?.programme_days||[]).find(d=>d.id===args.programme_day_id);
  if(!validLiveUuid(args.programme_day_id)||!day)throw Error('Choose a workout from your current programme.');
  return {day,existing:null,workout_name:areas.join(' & ')};
 }
 if(name==='create_workout_day'){
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(key=>!['programme_id','name','exercises'].includes(key)))throw Error('Choose only the requested workout details.');
  if(!validLiveUuid(args.programme_id)||args.programme_id!==programme?.id)throw Error('Choose your current training programme.');
  if(typeof args.name!=='string'||args.name.trim().length<1||args.name.trim().length>80)throw Error('Choose a workout name under 80 characters.');
  if(!Array.isArray(args.exercises)||args.exercises.length<1||args.exercises.length>8)throw Error('Choose 1–8 exercises for the new workout.');
  if((programme.programme_days||[]).length>=6)throw Error('Keep your programme to at most 6 workout days.');
  let total=0;const ids=new Set();
  for(const item of args.exercises){
   if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).some(k=>!['exercise_id','sets','rep_min','rep_max','rest_seconds'].includes(k)))throw Error('Choose valid exercises and targets.');
   if(!validLiveUuid(item.exercise_id)||!context.exercises.some(e=>e.id===item.exercise_id)||ids.has(item.exercise_id))throw Error('Choose distinct, available exercises from your library.');
   if(!Number.isInteger(item.sets)||item.sets<1||item.sets>4||!Number.isInteger(item.rep_min)||!Number.isInteger(item.rep_max)||item.rep_min<5||item.rep_max>20||item.rep_min>item.rep_max||!Number.isInteger(item.rest_seconds)||item.rest_seconds<45||item.rest_seconds>180)throw Error('Use 1–4 sets, a rep range from 5 to 20 and 45–180 seconds of rest.');
   total+=item.sets;ids.add(item.exercise_id);
  }
  if(total>24)throw Error('Keep each workout to at most 24 working sets.');
  return {day:null,existing:null,created_day:true};
 }
 const addition=name==='add_workout_exercise', replacement=name==='replace_workout_exercise', removal=name==='remove_workout_exercise', targets=name==='change_workout_targets';
 if(!addition&&!replacement&&!removal&&!targets)throw Error('Unsupported workout edit.');
 const allowed=addition?['programme_day_id','exercise_id','sets','rep_min','rep_max','rest_seconds']:replacement?['programme_exercise_id','exercise_id','sets','rep_min','rep_max','rest_seconds']:removal?['programme_exercise_id']:['programme_exercise_id','sets','rep_min','rep_max','rest_seconds'];
 if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(key=>!allowed.includes(key)))throw Error('Choose only the requested workout details.');
 const days=Array.isArray(programme?.programme_days)?programme.programme_days:[];
 const id=addition?args.programme_day_id:args.programme_exercise_id;
 if(!validLiveUuid(id))throw Error(addition?'Choose a specific workout from your current programme.':'Choose a specific exercise from your current programme.');
 const day=addition?days.find(d=>d.id===id):days.find(d=>(d.programme_exercises||[]).some(e=>e.id===id));
 if(!day)throw Error('Choose a workout or exercise from your current programme.');
 const rows=(day.programme_exercises||[]).filter(row=>!row.retired_on);
 const existing=addition?null:rows.find(row=>row.id===id);
 if(!addition&&!existing)throw Error('Choose an active exercise from your current programme.');
 if(targets)return {day,existing,patch:workoutTargetPatch(args,rows).patch};
 if(removal)return {day,existing};
 const exercise=context.exercises.find(item=>item.id===args.exercise_id);
 if(!validLiveUuid(args.exercise_id)||!exercise)throw Error('Choose an available exercise from your library.');
 if(!Number.isInteger(args.sets)||args.sets<1||args.sets>4||!Number.isInteger(args.rep_min)||!Number.isInteger(args.rep_max)||args.rep_min<5||args.rep_max>20||args.rep_min>args.rep_max||!Number.isInteger(args.rest_seconds)||args.rest_seconds<45||args.rest_seconds>180)throw Error('Use 1–4 sets, a rep range from 5 to 20 and 45–180 seconds of rest.');
 if(rows.some(row=>row.id!==existing?.id&&row.exercise_id===args.exercise_id))throw Error('That exercise is already in this workout.');
 if(replacement&&existing.exercise_id===args.exercise_id)throw Error('Choose a different exercise to replace it.');
 if(addition&&rows.length>=8)throw Error('Keep each workout to at most 8 exercises.');
 const current=rows.reduce((sum,row)=>sum+Number(row.target_sets||0),0), next=current-(existing?Number(existing.target_sets||0):0)+args.sets;
 if(next>24&&next>current)throw Error('Keep each workout to at most 24 working sets.');
 return {day,existing,exercise};
}

