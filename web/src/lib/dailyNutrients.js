import {mealTotals} from '../../../supabase/functions/_shared/nutrition/planner.js';

// Label values describe the amount eaten. Missing values remain unknown and
// are never invented; the overview labels its sums as potentially incomplete.
export function dailyNutrients(entries, foods) {
 return entries.reduce((sum,entry)=>{
  const snapshot=entry.meal_snapshot;
  if(snapshot?.items){try{const totals=mealTotals(snapshot.items,foods);for(const key of ['protein','carbs','fat'])sum[key]+=totals[key];}catch{/* An incomplete entry cannot contribute a reliable estimate. */}}
  else if(snapshot?.product_macros){for(const key of ['protein','carbs','fat']){const value=snapshot.product_macros[key];if(typeof value==='number'&&Number.isFinite(value)&&value>=0)sum[key]+=value;}}
  return sum;
 },{protein:0,carbs:0,fat:0});
}
