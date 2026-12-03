import {describe,it,expect} from 'vitest';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import {buildPlan} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import {LIVE_ACCOUNT_TOOLS,validLiveDay,validLiveUuid,publicFoodEntry,replacePlannedMeal,workoutTargetPatch} from '../../../../supabase/functions/_shared/liveCoachTools.js';

const context={foods,kitchen:{pantry:foods.map(f=>f.id),equipment:[]},diet:'regular',excludes:[],target:2200,day:'2026-12-03'};
const replacement={slot:'lunch',name:'Chicken and rice',preparation:'Serve cooked ingredients together.',items:[{food_id:'171477',grams:150},{food_id:'169704',grams:180},{food_id:'169967',grams:120}]};
const plan=()=>({target:2200,plan:buildPlan(2200,foods,'regular',[])});

describe('Live coach account tools',()=>{
 it('offers only specific account actions and no general data or app access',()=>{
  expect(LIVE_ACCOUNT_TOOLS.map(x=>x.function.name)).toEqual(['get_training_data','get_nutrition_data','get_food_diary','remove_logged_food','replace_planned_meal','change_workout_targets']);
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
});

