import foods from '../../../supabase/functions/_shared/nutrition/foods.json';
import {householdPortion} from './householdPortion.js';
import {searchFoods} from './foodSearch.js';
import {localDay} from '../../../supabase/functions/_shared/nutrition/planner.js';

const slots=['breakfast','lunch','snack','dinner'];
const unit=/\b(\d+(?:[.,]\d+)?)\s*(?:grams?|g)\b/gi;
// Approximate edible weights for one whole fruit, not peel or core.
// USDA ERS serving weights: https://ers.usda.gov/media/11379/appendix-2-estimation-of-serving-weights-for-individual-commodities.pdf
// Kiwi: FDA raw fruit poster, 2 medium = 148 g: https://www.fda.gov/food/food-labeling-nutrition/raw-fruits-poster-text-version-accessible-version
const wholeFruit={banana:{id:'173944',grams:118},apple:{id:'171688',grams:138},orange:{id:'09211',grams:131},peach:{id:'09236',grams:117},pear:{id:'09252',grams:166},plum:{id:'09279',grams:66},kiwi:{id:'09148',grams:74}};

// Everyday foods should not be buried beneath processed products. These are
// catalogue IDs, not guessed nutrient values; each option keeps its real name
// and preparation method visible for the user's confirmation.
function basicFoodMatches(catalogue, query) {
 const words=query.toLowerCase().trim().replace(/\bpotatoes\b/g,'potato').replace(/\bcarrots\b/g,'carrot').replace(/\bapples\b/g,'apple').replace(/\bminced\b/g,'mince');
 const modifiers='(?:plain|regular|fresh|white|whole|raw|uncooked|cooked|boiled|microwave|microwaved)';
 const simple=new RegExp(`^(?:(?:${modifiers})\\s+)*(potato|carrot|apple)(?:\\s+(?:${modifiers}))*$`);
 const found=words.match(simple);
 let choices;
 if(found){
  const kind=found[1],raw=/\b(?:raw|uncooked)\b/.test(words),cooked=/\b(?:cooked|boiled|microwave|microwaved)\b/.test(words);
  if(raw&&cooked)return [];
  if(kind==='apple'){if(cooked)return null;choices=['171688'];}
  else if(kind==='potato')choices=raw?['170026']:/\b(?:microwave|microwaved)\b/.test(words)?['170441']:cooked?['170438']:['170438','170026'];
  else choices=raw?['170393']:cooked?['170394']:['170393','170394'];
 } else if(/^(?:beef\s+)?(?:mince|ground beef|beef mince)(?:\s+meat)?$/.test(words)||/^(?:cooked|raw|uncooked)\s+(?:beef\s+)?(?:mince|ground beef)$/.test(words)||/^(?:beef\s+)?(?:mince|ground beef)\s+(?:cooked|raw|uncooked)$/.test(words)) {
  const raw=/\b(?:raw|uncooked)\b/.test(words),cooked=/\bcooked\b/.test(words);
  choices=raw?['174030']:cooked?['171794']:['171794','174030'];
 } else return null;
 return choices.map(id=>catalogue.find(food=>food.id===id)).filter(Boolean);
}

export function validQuickCommandDay(day,now=new Date()) {
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
 const parsed=new Date(`${day}T12:00:00`);
 if(!Number.isFinite(parsed.getTime())||localDay(parsed)!==day)return false;
 const earliest=new Date(now);earliest.setDate(earliest.getDate()-365);
 return day>=localDay(earliest)&&day<=localDay(now);
}

// Deliberately small grammar: never infer a food, portion or date from a vague request.
export function prepareQuickCommand(text,{day=localDay()}={}) {
 const original=String(text||'').trim();
 if(!validQuickCommandDay(day))return {status:'clarify',message:'Choose a valid past or current day in the food diary.',options:[]};
 if(!original)return {status:'clarify',message:'Say or type a food and its weight in grams.',options:[]};
 if(/\b(remove|delete|subtract|cancel|replace|change|undo|erase|don'?t|do not|never)\b/i.test(original))return {status:'unsupported',message:'This quick command only adds food. Please use your food diary to change or remove entries.',options:[]};
 if(/\b(yesterday|tomorrow|last night|last week|previous|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(original))return {status:'unsupported',message:'Choose the day in your food diary instead of speaking a date.',options:[]};
 if(day!==localDay()&&/\btoday\b/i.test(original))return {status:'clarify',message:'This diary is showing a different day. Choose today in the diary to log for today.',options:[]};
 if(/[+\-−]\s*\d|\d\s*,\s*\d|\b\d+\.\d{3}\b|(?:^|\s)\.\d+\s*(?:grams?|g)\b|\b\d*\.\d+\s+(?:whole\s+)?(?:bananas?|apples?|oranges?|peaches?|pears?|plums?|kiwis?)\b/i.test(original))return {status:'clarify',message:'Please enter an unsigned weight in grams without commas or ambiguous separators.',options:[]};
 if(/\b(and|plus|with)\b/i.test(original)||/[&+]/.test(original))return {status:'unsupported',message:'Please log one food at a time.',options:[]};
 const quantities=[...original.matchAll(unit)];
 if(!quantities.length){
   const phrase=original.replace(/\b(?:please|can you|could you|i ate|i had|add|log|record|track|today|for|breakfast|lunch|dinner|snack)\b/gi,' ').trim().replace(/[.!?]$/,'').replace(/\s+/g,' ');
   const portion=householdPortion(phrase);
   if(portion){
     const slot=original.toLowerCase().match(/\b(breakfast|lunch|snack|dinner)\b/)?.[1]||'snack';
     const item=foods.find(f=>f.id===portion.id);
     return {status:'ready',message:'Estimated portion. Check the grams before saving.',slot,day,grams:portion.grams,
       estimatedPortion:true,options:[option(item,portion.grams)]};
   }
   if(/^(?:[1-6]|an?|one|two|three|four|five|six) eggs?$/i.test(phrase))
     return {status:'clarify',message:'How were the eggs prepared? Try “two boiled eggs” or add a weight in grams.',options:[]};
 }
 const fruitMatch=quantities.length===0?original.toLowerCase().match(/\b(one|two|three|four|five|a|an|1|2|3|4|5)\s+(?:whole\s+)?(bananas?|apples?|oranges?|peaches?|pears?|plums?|kiwis?)\b/):null;
 const singular=fruitMatch?.[2]==='peaches'?'peach':fruitMatch?.[2].replace(/s$/,'');
 const fruit=wholeFruit[singular];
 if(quantities.length!==1&&!fruit)return {status:'clarify',message:'Try a weight in grams, two boiled eggs, one slice of brown bread or a whole fruit.',options:[]};
 const count=fruit?({one:1,a:1,an:1,two:2,three:3,four:4,five:5}[fruitMatch[1]]||Number(fruitMatch[1])):null;
 const grams=fruit?fruit.grams*count:Number(quantities[0][1]);
 if(!Number.isFinite(grams)||grams<1||grams>1500)return {status:'clarify',message:'Choose a weight between 1 and 1,500 grams.',options:[]};
 const slot=(original.toLowerCase().match(/\b(breakfast|lunch|snack|dinner)\b/)||[])[1]||'snack';
 let query=original.replace(unit,' ').replace(/\b(?:i['’]d like|i would like|food\s+diary|calorie\s+(?:bank|book)|giq|gym\s*iq|please|could|would|can|you|put|me|some|about|approximately|roughly|around|add|log|record|track|ate|eaten|i|had|have|for|to|into|in|my|the|a|an|of|today|breakfast|lunch|snack|dinner)\b/gi,' ').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
 if(fruit)query=query.replace(new RegExp(`\\b${fruitMatch[1]}\\b`,'i'),' ').replace(/\bwhole\b/gi,' ').trim();
 if(fruit&&!new RegExp(`^${fruitMatch[2]}$`,'i').test(query))return {status:'clarify',message:'For an estimated portion, specify one whole fruit or enter its weight in grams.',options:[]};
 query=query.replace(/\bpeaches\b/gi,'peach').replace(/\bminced\s+meat\b/gi,'mince').replace(/\bminced\b/gi,'mince');
 if(!query)return {status:'clarify',message:'Please say which food you ate.',grams,slot,options:[]};
 const dryGrain=/\b(rice|pasta|noodles?|oats?|grains?)\b/i.test(query);
 query=query.replace(/\buncooked\b/gi,dryGrain?'dry':'raw');
 if(dryGrain)query=query.replace(/\braw\b/gi,'dry');
 const directFruit=fruit&&new RegExp(`^${fruitMatch[2]}$`,'i').test(query)?foods.filter(f=>f.id===fruit.id):null;
 let candidates=directFruit??basicFoodMatches(foods,query)??searchFoods(foods,query,40);
 const processed=/\b(chips?|crisps?|fries|fried|cake|pie|biscuits?|cookies?|candy|candied|battered|breaded|juice|sauce)\b/i;
 const minced=/\b(mince|minced|ground)\b/i;
 const state=/\b(raw|dry|cooked|boiled|baked|roasted|grilled|microwaved)\b/i.exec(query)?.[1]?.toLowerCase();
 candidates=candidates.filter(f=>{
  if(!processed.test(query)&&processed.test(f.name)&&!/^baked beans?$/i.test(query)&&f.name.toLowerCase()!==query.toLowerCase())return false;
  if(!minced.test(query)&&minced.test(f.name))return false;
  if(!state)return true;
  const label=`${f.name} ${(f.synonyms||[]).join(' ')}`.toLowerCase();
  if(state==='raw'||state==='dry')return new RegExp(`\\b${state}\\b`).test(label)&&!/\b(cooked|boiled|roasted|grilled|baked)\b/.test(f.name.toLowerCase());
  return new RegExp(`\\b${state==='cooked'?'(?:cooked|boiled|roasted|grilled|baked|microwaved)':state}\\b`).test(label)&&!/\b(raw|dry)\b/.test(f.name.toLowerCase());
 }).slice(0,12);
 const options=candidates.map(food=>option(food,grams));
 if(!options.length)return {status:'clarify',message:'No matching food found. Try a more specific food name or use the food diary.',grams,slot,query,options:[]};
 return {status:options.length===1?'ready':'choose',message:fruit?'Estimated edible weight for an average whole fruit. Adjust the grams if needed.':'Check the food and weight before saving.',day,grams,slot,query,options,estimatedPortion:!!fruit};
}

export async function executeQuickCommand({client,foodId,grams,slot='snack',requestId,day}) {
 const food=foods.find(item=>item.id===foodId);
 if(!food||!Number.isFinite(grams)||grams<1||grams>1500||!slots.includes(slot)||!requestId||!validQuickCommandDay(day))throw Error('Check the food, date and weight before saving.');
 const {error}=await client.rpc('log_nutrition_food',{p_id:requestId,p_day:day,p_slot:slot,p_name:food.name,p_items:[{food_id:food.id,grams}],p_kcal:null});
 if(error)throw Error(error.message||'Could not save this food. Please try again.');
 if(typeof window!=='undefined')window.dispatchEvent(new Event('gymiq-coach-updated'));
 return {id:requestId,day,slot,name:food.name,grams};
}

function option(food,grams){return {id:food.id,name:food.name,kcalPer100:food.kcal,kcal:Math.round(food.kcal*grams/100),protein:Math.round(food.protein*grams/100),carbs:Math.round(food.carbs*grams/100),fat:Math.round(food.fat*grams/100)};}
