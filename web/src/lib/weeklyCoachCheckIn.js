import {addDays} from '../../../supabase/functions/_shared/workoutWeek.js';

const finite=value=>value!==null&&value!==undefined&&Number.isFinite(Number(value));

// Only report recorded, complete data; missing records are never treated as zero.
export function weeklyCoachCheckIn(trainingResult, nutritionResult, today) {
  const training=trainingResult?.training, nutrition=nutritionResult?.nutrition, weight=nutritionResult?.weight;
  const coverage=trainingResult?.coverage||{}, nutritionCoverage=nutritionResult?.coverage||{};
  const unavailable=new Set(nutritionCoverage.unavailable_sections||[]);
  const start=addDays(today,-6);
  const foodKnown=Array.isArray(nutrition?.days)&&!unavailable.has('foodPeriod0');
  const complete=foodKnown?nutrition.days.filter(day=>day.day>=start&&day.day<=today&&day.marked_complete&&finite(day.logged_kcal)):[];
  const average=complete.length?Math.round(complete.reduce((sum,day)=>sum+Number(day.logged_kcal),0)/complete.length):null;
  const workouts=finite(training?.finished_sessions_loaded_last7)?Number(training.finished_sessions_loaded_last7):null;
  const weightChange=finite(weight?.observed_weekly_change_kg)?Number(weight.observed_weekly_change_kg):null;
  const nextStep=workouts===0?'If it fits your schedule, choose a manageable workout for the coming week.':
    foodKnown&&!complete.length?'Mark a day complete when you have finished logging it, so your food trends can be compared.':
    weightChange===null?'If weight trends matter to you, add check-ins over time.':'Discuss your trends with your coach and choose one small next step.';
  return {
    workouts,
    previousWorkouts:finite(training?.finished_sessions_loaded_previous7)?Number(training.finished_sessions_loaded_previous7):null,
    trainingMayBeIncomplete:!!coverage.training_sample_may_be_truncated,
    foodKnown, completeFoodDays:complete.length, averageKcal:average,
    weightChange,nextStep,
  };
}

