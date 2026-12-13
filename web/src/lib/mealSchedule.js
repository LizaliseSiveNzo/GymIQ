import { SLOTS, mealTotals, planMatchesDiet } from '../../../supabase/functions/_shared/nutrition/planner.js';

export const EVERY_DAY = -1;
export const weekday = date => (new Date(date + 'T12:00:00').getDay() + 6) % 7;
export const weekOf = day => Array.from({length:7}, (_,i) => {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() - weekday(day) + i);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
});

// Each revision starts on its chosen local date. An exception replaces only its
// own weekday. Returning to the default records an empty exception for that date.
export function resolveSchedule(day, versions, dated = null) {
  function latest(scope) {
    return versions.filter(v => v.weekday === scope && v.starts_on <= day)
      .sort((a,b) => b.starts_on.localeCompare(a.starts_on) || b.created_at.localeCompare(a.created_at))[0];
  }
  const base = latest(EVERY_DAY);
  const specific = latest(weekday(day));
  const custom = Boolean(specific?.plan);
  const recurring = custom ? specific : base;
  // A newer single-date change from Coach remains visible on that date.
  const newer = dated?.day === day && (!recurring?.plan ||
    Date.parse(dated.created_at) > Math.max(Date.parse(recurring.created_at),Date.parse(specific?.created_at)||0));
  return {base, custom, current:newer ? dated : recurring?.plan ? recurring : null};
}

export function checkedPlan(meals, foods, settings = {}) {
  if (!Array.isArray(meals) || meals.length !== SLOTS.length) throw Error('Complete all four meals first.');
  const result = SLOTS.map(slot => {
    const m = meals.find(item => item?.slot === slot);
    if (typeof m?.name !== 'string' || !m.name.trim() || m.name.length > 100) throw Error('Check the name for ' + slot + '.');
    const totals = mealTotals(m.items, foods);
    if (totals.kcal < 1 || totals.kcal > 10000) throw Error('Check the portions for ' + slot + '.');
    const items = m.items.map(({food_id,grams}) => ({food_id,grams:Number(grams)}));
    return {slot,name:m.name.trim(),recipe_id:m.recipe_id||'coach-custom',items,...totals,
      ...(typeof m.preparation==='string' ? {preparation:m.preparation} : {})};
  });
  // Recheck actual ingredients even if a preset or old recipe ID looks valid.
  if (!planMatchesDiet(result.map(m=>({...m,recipe_id:'coach-custom'})), foods, settings.diet, settings.excludes)) {
    throw Error('This plan does not match your meal preferences or exclusions.');
  }
  return planMatchesDiet(result,foods,settings.diet,settings.excludes)
    ? result : result.map(meal=>({...meal,recipe_id:'coach-custom'}));
}
