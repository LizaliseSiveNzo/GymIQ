import {describe,expect,it} from 'vitest';
import {weeklyCoachCheckIn} from '../weeklyCoachCheckIn.js';

describe('weekly coach check-in',()=>{
  it('uses only completed food days and recorded weight trends',()=>{
    const result=weeklyCoachCheckIn({coverage:{},training:{finished_sessions_loaded_last7:3,finished_sessions_loaded_previous7:2}},
      {coverage:{},nutrition:{days:[{day:'2026-12-01',marked_complete:true,logged_kcal:1800},{day:'2026-12-02',marked_complete:false,logged_kcal:400},{day:'2026-12-03',marked_complete:true,logged_kcal:2000}]},weight:{observed_weekly_change_kg:-0.4}},'2026-12-03');
    expect(result.workouts).toBe(3);expect(result.previousWorkouts).toBe(2);expect(result.completeFoodDays).toBe(2);expect(result.averageKcal).toBe(1900);expect(result.weightChange).toBe(-0.4);
  });
  it('does not turn missing records into zero food intake or a weight change',()=>{
    const result=weeklyCoachCheckIn({coverage:{},training:{finished_sessions_loaded_last7:null}},
      {coverage:{unavailable_sections:['foodPeriod0']},nutrition:{days:[]},weight:{observed_weekly_change_kg:null}},'2026-12-03');
    expect(result.workouts).toBeNull();expect(result.foodKnown).toBe(false);expect(result.averageKcal).toBeNull();expect(result.weightChange).toBeNull();
  });
  it('excludes complete days outside the last week',()=>{
    const result=weeklyCoachCheckIn({training:{finished_sessions_loaded_last7:1}},{coverage:{},nutrition:{days:[{day:'2026-11-25',marked_complete:true,logged_kcal:2300}]},weight:{}},'2026-12-03');
    expect(result.completeFoodDays).toBe(0);expect(result.averageKcal).toBeNull();
  });
});

