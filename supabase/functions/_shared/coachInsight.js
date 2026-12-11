import {FOOD_INSIGHTS} from './nutrition/foodInsightRecipes.js';
import {mealTotals} from './nutrition/planner.js';

const normalise=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const contains=(message,value)=>{const term=normalise(value);return term.length>=4&&(` ${message} `).includes(` ${term} `)};
const allergenTerms={milk:'(?:dairy|milk|lactose)',egg:'eggs?',fish:'fish',wheat:'wheat',gluten:'gluten',soy:'soya?|soybeans?',nuts:'(?:nuts?|peanuts?|tree nuts?)'};
export function explicitRestrictions(value){
 const text=normalise(value),excludes=[];
 for(const [key,term] of Object.entries(allergenTerms))if(new RegExp(`\\b(?:${term}) free\\b|\\b(?:no|without|avoid|allergic to|allergy to) (?:any )?(?:${term})\\b`).test(text))excludes.push(key);
 const vegan=/(?<!not )(?<!non )\bvegan\b/.test(text),vegetarian=/(?<!not )(?<!non )\bvegetarian\b/.test(text);
 return {diet:vegan?'vegan':vegetarian?'vegetarian':null,excludes};
}
export function coachInsightContext(message,history,catalogue,foods,{diet='regular',excludes=[]}={}){
 const text=normalise([message,...(Array.isArray(history)?history.slice(0,1).map(x=>x.prompt):[])].join(' '));
 const exercises=(catalogue||[]).filter(e=>contains(text,e.name)).slice(0,3).map(e=>({name:e.name,primary_muscle:e.primary_muscle_id,secondary_muscles:Object.keys(e.secondary_muscle_fraction||{}),instructions:e.cue_text||null,setup:e.setup_notes||null}));
 const current=explicitRestrictions(message),previous=explicitRestrictions(history?.[0]?.prompt),requestDiet=current.diet||previous.diet;
 const effectiveDiet=diet==='vegan'||requestDiet==='vegan'?'vegan':diet==='vegetarian'||requestDiet==='vegetarian'?'vegetarian':'regular';
 const omitted=new Set([...(Array.isArray(excludes)?excludes:[]),...current.excludes,...previous.excludes]);
 const matched=FOOD_INSIGHTS.filter(d=>[d.name,...d.aliases,...d.versions.map(v=>v.name)].some(x=>contains(text,x))).slice(0,3);
 const mealIdeas=matched.flatMap(d=>d.versions).filter(v=>v.items.every(i=>{const f=foods.find(food=>food.id===i.food_id);return f&&Array.isArray(f.allergens)&&(effectiveDiet==='regular'||f[effectiveDiet]===true)&&!f.allergens.some(a=>omitted.has(a));})).map(v=>({name:v.name,ingredients:v.items.map(i=>({name:foods.find(f=>f.id===i.food_id).name,grams:i.grams})),nutrition_estimate:mealTotals(v.items,foods),preparation:v.preparation}));
 return {exercises,meal_ideas:mealIdeas,...(matched.length&&!mealIdeas.length?{meal_ideas_status:'No matching Insight meal meets the stated restrictions. Ask for preferences or suggest other options; do not present incompatible recipes.'}:{})};
}
