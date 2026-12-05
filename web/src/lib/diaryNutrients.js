// USDA FoodData Central SR Legacy (April 2018), nutrient 2000, total sugars
// in grams per 100 g. Entries are matched by ID and exact source description.
// https://fdc.nal.usda.gov/download-datasets/
import sugarPer100g from './usdaSugarPer100g.json';

const nutrientKeys=['protein','carbs','fat','sugar'];
const known=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const round=value=>Math.round(value*10)/10;

// A missing nutrient stays unknown. A mixed meal's total is only reported
// when every ingredient has that nutrient; otherwise a partial sum could
// wrongly suggest a complete result.
export function diaryNutrients(entry,foods) {
 const rawKcal=entry?.kcal;
 const kcal=rawKcal!=null&&Number.isFinite(Number(rawKcal))?Math.abs(Number(rawKcal)):null;
 const result={name:entry?.label||entry?.name||'Food',kcal,protein:null,carbs:null,fat:null,sugar:null};
 const snapshot=entry?.meal_snapshot;
 if(Array.isArray(snapshot?.items)&&snapshot.items.length>0){
  const ingredients=snapshot.items.map(item=>({food:foods?.find(food=>food.id===item.food_id),grams:Number(item.grams)}));
  if(ingredients.some(({food,grams})=>!food||!Number.isFinite(grams)||grams<1||grams>1500))return result;
  for(const key of nutrientKeys){
   // USDA SR Legacy total sugars per 100g, matched by the exact source food
   // description. Foods without a verified value remain unknown.
   const value=food=>key==='sugar'?(food.sugar??sugarPer100g[food.id]):food[key];
   if(ingredients.every(({food})=>known(value(food))))result[key]=round(ingredients.reduce((sum,{food,grams})=>sum+value(food)*grams/100,0));
  }
 }else if(snapshot?.product_macros&&typeof snapshot.product_macros==='object'){
  for(const key of nutrientKeys){const value=snapshot.product_macros[key];if(known(value))result[key]=round(value);}
 }
 return result;
}
