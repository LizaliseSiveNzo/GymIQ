import {FOOD_INSIGHTS} from './nutrition/foodInsightRecipes.js';
import {mealTotals} from './nutrition/planner.js';

const normalise=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const contains=(message,value)=>{const term=normalise(value);return term.length>=4&&(` ${message} `).includes(` ${term} `)};
export function coachInsightContext(message,history,catalogue,foods){
 const text=normalise([message,...(Array.isArray(history)?history.slice(0,1).map(x=>x.prompt):[])].join(' '));
 const exercises=(catalogue||[]).filter(e=>contains(text,e.name)).slice(0,3).map(e=>({name:e.name,primary_muscle:e.primary_muscle_id,secondary_muscles:Object.keys(e.secondary_muscle_fraction||{}),instructions:e.cue_text||null,setup:e.setup_notes||null}));
 const mealIdeas=FOOD_INSIGHTS.filter(d=>[d.name,...d.aliases,...d.versions.map(v=>v.name)].some(x=>contains(text,x))).slice(0,3).flatMap(d=>d.versions.map(v=>({name:v.name,ingredients:v.items.map(i=>({name:foods.find(f=>f.id===i.food_id)?.name||'Unknown',grams:i.grams})),nutrition_estimate:mealTotals(v.items,foods),preparation:v.preparation})));
 return {exercises,meal_ideas:mealIdeas};
}
