const METRICS=['kcal','protein','carbs','fat'];
function valueFor(value){if(value===null||value===undefined||value==='')return null;const n=Number(value);return Number.isFinite(n)&&n>=0?n:null;}
export function photoMealTotals(items,foods){
 const totals=Object.fromEntries(METRICS.map(key=>[key,0]));
 if(!items.length)return Object.fromEntries(METRICS.map(key=>[key,null]));
 for(const item of items){
  const food=foods.find(f=>f.id===item.food_id),grams=valueFor(item.grams);
  if(!food||grams===null||grams<1||grams>1500)return Object.fromEntries(METRICS.map(key=>[key,null]));
  for(const key of METRICS){const n=valueFor(food[key]);if(n===null)totals[key]=null;else if(totals[key]!==null)totals[key]+=n*grams/100;}
 }
 return totals;
}
