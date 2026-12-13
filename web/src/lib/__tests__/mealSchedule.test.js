import {describe,it,expect} from 'vitest';
import {resolveSchedule,checkedPlan,weekOf,weekday,EVERY_DAY} from '../mealSchedule.js';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import {buildPlan,shufflePlan} from '../../../../supabase/functions/_shared/nutrition/planner.js';

const row=(starts_on,plan,scope=weekday(starts_on),hour='09')=>({
  starts_on,weekday:scope,plan,created_at:starts_on+'T'+hour+':00:00Z'
});
const base=row('2026-12-07','original',EVERY_DAY);
const monday=row('2026-12-14','Monday');
const tuesday=row('2026-12-15','Tuesday');
const versions=[tuesday,base,monday];
const meal=day=>resolveSchedule(day,versions).current?.plan;
describe('Recurring meal calendar',()=>{
  it('keeps the original template outside changed weekdays and before revisions',()=>{
    expect(meal('2026-12-06')).toBeUndefined();
    expect(meal('2026-12-07')).toBe('original');
    expect(meal('2026-12-08')).toBe('original');
    expect(weekOf('2026-12-23').map(meal)).toEqual(['Monday','Tuesday',...Array(5).fill('original')]);
    expect(weekOf('2027-01-03').map(meal)).toEqual(['Monday','Tuesday',...Array(5).fill('original')]);
  });
  it('takes the latest save on the same date and allows reverting one weekday',()=>{
    const rows=[...versions,row('2026-12-14','edited',0,'11'),row('2026-12-21',null)];
    expect(resolveSchedule('2026-12-14',rows).current.plan).toBe('edited');
    expect(resolveSchedule('2026-12-28',rows).current.plan).toBe('original');
    expect(resolveSchedule('2026-12-29',rows).current.plan).toBe('Tuesday');
  });
  it('honours newer dated coach changes without spreading them into later weeks',()=>{
    const coach={day:'2026-12-14',created_at:'2026-12-14T12:00:00Z',plan:'single'};
    expect(resolveSchedule(coach.day,versions,coach).current).toBe(coach);
    expect(resolveSchedule('2026-12-21',versions,coach).current.plan).toBe('Monday');
  });
  it('checks ingredients even when a recipe id is valid and recalculates totals',()=>{
    const meals=buildPlan(2200,foods,'regular',[]);
    const altered=structuredClone(meals);
    altered[0].kcal=1;
    expect(checkedPlan(altered,foods)[0].kcal).toEqual(meals[0].kcal);
    altered[0].items=[{food_id:foods.find(f=>f.allergens.includes('milk')).id,grams:80}];
    expect(()=>checkedPlan(altered,foods,{excludes:['milk']})).toThrow(/exclusions/);
    expect(()=>checkedPlan(meals.slice(1),foods)).toThrow(/four/);
  });
  it('keeps other slots when shuffling one meal',()=>{
    const meals=buildPlan(2200,foods,'regular',[]);
    const next=shufflePlan(meals,2200,foods,'regular',[],'breakfast');
    expect(next[0]).not.toEqual(meals[0]);
    expect(next.slice(1)).toEqual(meals.slice(1));
  });
});
