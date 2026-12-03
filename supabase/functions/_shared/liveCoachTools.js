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
];
export const LIVE_ACCOUNT_TOOL_NAMES=new Set(LIVE_ACCOUNT_TOOLS.map(t=>t.function.name));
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
  if(dayExercises.reduce((sum,item)=>sum+(item.id===exercise.id?args.sets:item.target_sets),0)>24)throw Error('Keep each workout to at most 24 working sets.');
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

