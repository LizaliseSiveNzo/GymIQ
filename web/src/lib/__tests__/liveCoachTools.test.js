import {describe,it,expect} from 'vitest';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import {buildPlan} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import {LIVE_ACCOUNT_TOOLS,validLiveDay,validLiveUuid,publicFoodEntry,replacePlannedMeal,workoutTargetPatch,workoutEditRequest,sameWorkoutRequest} from '../../../../supabase/functions/_shared/liveCoachTools.js';
import {currentProgrammeFacts} from '../../../../supabase/functions/_shared/coachContext.js';

const context={foods,kitchen:{pantry:foods.map(f=>f.id),equipment:[]},diet:'regular',excludes:[],target:2200,day:'2026-12-03'};
const replacement={slot:'lunch',name:'Chicken and rice',preparation:'Serve cooked ingredients together.',items:[{food_id:'171477',grams:150},{food_id:'169704',grams:180},{food_id:'169967',grams:120}]};
const plan=()=>({target:2200,plan:buildPlan(2200,foods,'regular',[])});

describe('Live coach account tools',()=>{
 it('offers only specific account actions and no general data or app access',()=>{
  expect(LIVE_ACCOUNT_TOOLS.map(x=>x.function.name)).toEqual(['get_training_data','get_nutrition_data','get_food_diary','remove_logged_food','replace_planned_meal','change_workout_targets','add_workout_exercise','replace_workout_exercise','remove_workout_exercise','create_workout_day','rename_workout_day']);
 });
 it('limits diary requests to valid local days within the past year',()=>{
  expect(validLiveDay('2026-12-03','2026-12-03')).toBe(true);
  expect(validLiveDay('2026-02-31','2026-12-03')).toBe(false);
  expect(validLiveDay('2027-01-01','2026-12-03')).toBe(false);
  expect(validLiveDay('2024-01-01','2026-12-03')).toBe(false);
 });
 it('requires an exact entry identifier and shares only necessary food fields',()=>{
  expect(validLiveUuid('f2b74c2c-0dc0-49db-80cc-0649da412341')).toBe(true);
  expect(validLiveUuid('all')).toBe(false);
  expect(publicFoodEntry({id:'id',label:'Eggs',meal_slot:'breakfast',kcal:-150,user_id:'private'})).toEqual({entry_id:'id',name:'Eggs',slot:'breakfast',kcal:150});
 });
 it('replaces only the requested meal while preserving the other meals',()=>{
  const saved=plan(),result=replacePlannedMeal(replacement,context,saved);
  expect(result.kind).toBe('meal_plan');
  expect(result.payload.meals.find(x=>x.slot==='lunch').name).toBe('Chicken and rice');
  for(const slot of ['breakfast','snack','dinner'])expect(result.payload.meals.find(x=>x.slot===slot)).toEqual(saved.plan.find(x=>x.slot===slot));
 });
 it('rejects a missing plan, stale goal and disallowed ingredients',()=>{
  expect(()=>replacePlannedMeal(replacement,context,null)).toThrow(/complete meal plan/);
  expect(()=>replacePlannedMeal(replacement,{...context,target:2100},plan())).toThrow(/guide changed/);
  expect(()=>replacePlannedMeal(replacement,{...context,diet:'vegetarian'},plan())).toThrow(/diet/);
 });
 it('changes only the requested exercise targets and keeps the remaining data intact',()=>{
  const rows=[{id:'f2b74c2c-0dc0-49db-80cc-0649da412341',name:'Squat',target_sets:3},{id:'b1f1b1b1-1111-4111-8111-111111111111',name:'Press',target_sets:3}];
  const result=workoutTargetPatch({programme_exercise_id:rows[0].id,sets:4,rep_min:8,rep_max:12,rest_seconds:90},rows);
  expect(result.exercise).toBe(rows[0]);expect(result.patch).toEqual({target_sets:4,rep_min:8,rep_max:12,target_reps:'8-12',rest_seconds:90});
 });
 it('rejects unknown exercises, invalid targets, extra fields and excessive volume',()=>{
  const id='f2b74c2c-0dc0-49db-80cc-0649da412341',rows=[{id,target_sets:3}];
  expect(()=>workoutTargetPatch({programme_exercise_id:id,sets:5},rows)).toThrow(/1–4/);
  expect(()=>workoutTargetPatch({programme_exercise_id:id,rep_min:8},rows)).toThrow(/both ends/);
  expect(()=>workoutTargetPatch({programme_exercise_id:id,rest_seconds:10},rows)).toThrow(/45/);
  expect(()=>workoutTargetPatch({programme_exercise_id:id,name:'Other'},rows)).toThrow(/only/);
  expect(()=>workoutTargetPatch({programme_exercise_id:id,sets:4},[...rows,...Array.from({length:6},(_,i)=>({id:String(i),target_sets:4}))])).toThrow(/24/);
  expect(()=>workoutTargetPatch({programme_exercise_id:id,sets:3},[])).toThrow(/current programme/);
 });
 it('targets exactly one workout and preserves unrelated days for add, replace and remove',()=>{
  const dayId='11223344-2222-4222-8222-222222222222',otherDay='22334455-2222-4222-8222-222222222222',oldId='33445566-2222-4222-8222-222222222222',oldExercise='44556677-2222-4222-8222-222222222222',newExercise='55667788-2222-4222-8222-222222222222';
  const old={id:oldId,exercise_id:oldExercise,target_sets:3}, programme={programme_days:[{id:dayId,programme_exercises:[old]},{id:otherDay,programme_exercises:[]}]},ctx={exercises:[{id:newExercise,name:'Row'}]};
  const targets={exercise_id:newExercise,sets:3,rep_min:8,rep_max:12,rest_seconds:90};
  expect(workoutEditRequest('add_workout_exercise',{programme_day_id:dayId,...targets},programme,ctx)).toMatchObject({day:programme.programme_days[0],exercise:ctx.exercises[0]});
  expect(workoutEditRequest('replace_workout_exercise',{programme_exercise_id:oldId,...targets},programme,ctx)).toMatchObject({day:programme.programme_days[0],existing:old});
  expect(workoutEditRequest('remove_workout_exercise',{programme_exercise_id:oldId},programme,ctx)).toMatchObject({day:programme.programme_days[0],existing:old});
  expect(programme.programme_days[1].programme_exercises).toEqual([]);
  expect(()=>workoutEditRequest('remove_workout_exercise',{programme_exercise_id:oldId,day:otherDay},programme,ctx)).toThrow(/only/);
  expect(()=>workoutEditRequest('add_workout_exercise',{programme_day_id:otherDay,...targets,exercise_id:oldExercise},programme,ctx)).toThrow(/available/);
 });
 it('allows a replacement or target reduction in an already high-volume workout, but not an increase',()=>{
  const id='33445566-2222-4222-8222-222222222222',day='11223344-2222-4222-8222-222222222222',oldEx='44556677-2222-4222-8222-222222222222',newEx='55667788-2222-4222-8222-222222222222';
  const rows=[{id,exercise_id:oldEx,target_sets:3},...Array.from({length:8},(_,i)=>({id:String(i),target_sets:3}))];
  expect(workoutTargetPatch({programme_exercise_id:id,sets:2},rows).patch.target_sets).toBe(2);
  expect(()=>workoutTargetPatch({programme_exercise_id:id,sets:4},rows)).toThrow(/24/);
  const programme={programme_days:[{id:day,programme_exercises:rows}]},ctx={exercises:[{id:newEx}]};
  expect(workoutEditRequest('replace_workout_exercise',{programme_exercise_id:id,exercise_id:newEx,sets:3,rep_min:8,rep_max:12,rest_seconds:90},programme,ctx).existing.id).toBe(id);
  expect(()=>workoutEditRequest('add_workout_exercise',{programme_day_id:day,exercise_id:newEx,sets:3,rep_min:8,rep_max:12,rest_seconds:90},programme,ctx)).toThrow(/8 exercises/);
 });
 it('validates a new day against the actual programme and available exercises',()=>{
  const programmeId='11223344-2222-4222-8222-222222222222',ex='55667788-2222-4222-8222-222222222222';
  const programme={id:programmeId,programme_days:[{id:'one'}]},ctx={exercises:[{id:ex}]};
  expect(currentProgrammeFacts(programme).id).toBe(programmeId);
  const item={exercise_id:ex,sets:3,rep_min:8,rep_max:12,rest_seconds:90};
  const args={programme_id:programmeId,name:'Pull day',exercises:[item]};
  expect(workoutEditRequest('create_workout_day',args,programme,ctx)).toEqual({day:null,existing:null,created_day:true});
  expect(()=>workoutEditRequest('create_workout_day',{...args,programme_id:'22334455-2222-4222-8222-222222222222'},programme,ctx)).toThrow(/current training programme/);
  expect(()=>workoutEditRequest('create_workout_day',{...args,exercises:[item,item]},programme,ctx)).toThrow(/distinct/);
  expect(()=>workoutEditRequest('create_workout_day',args,{...programme,programme_days:Array(6).fill({})},ctx)).toThrow(/6 workout/);
  expect(()=>workoutEditRequest('create_workout_day',args,programme,{exercises:[]})).toThrow(/available/);
 });
 it('renames exactly one workout using only allowed training focus areas',()=>{
  const id='11223344-2222-4222-8222-222222222222',programme={programme_days:[{id,name:'Full Body A'}]};
  expect(workoutEditRequest('rename_workout_day',{programme_day_id:id,focus_areas:['Chest','Arms']},programme,{})).toMatchObject({day:programme.programme_days[0],workout_name:'Chest & Arms'});
  for(const focus_areas of [[],['Super workout'],['Chest','Chest'],['Full Body','Abs'],['Chest','Arms','Abs','Legs']])expect(()=>workoutEditRequest('rename_workout_day',{programme_day_id:id,focus_areas},programme,{})).toThrow();
  expect(()=>workoutEditRequest('rename_workout_day',{programme_day_id:'unknown',focus_areas:['Abs']},programme,{})).toThrow();
 });
 it('matches idempotent retries despite different JSON object key orders',()=>{
  expect(sameWorkoutRequest({name:'Pull',exercises:[{exercise_id:'id',sets:3}]},{exercises:[{sets:3,exercise_id:'id'}],name:'Pull'})).toBe(true);
  expect(sameWorkoutRequest({name:'Pull',exercises:[{exercise_id:'id',sets:3}]},{name:'Pull',exercises:[{exercise_id:'id',sets:4}]})).toBe(false);
 });
});

