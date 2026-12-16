import products from '../../../supabase/functions/_shared/nutrition/saFoods.json';
import {commandIndex,normalizeMeasures} from './quickLanguage.js';
import foods from '../../../supabase/functions/_shared/nutrition/foods.json';
import {householdPortion} from './householdPortion.js';
import {searchFoods} from './foodSearch.js';
import {localDay} from '../../../supabase/functions/_shared/nutrition/planner.js';

const slots=['breakfast','lunch','snack','dinner'];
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

const drinks=products.filter(p=>p.unit==='ml'&&p.kcal_per_100g>0).map(p=>({
 id:'drink:'+p.name,name:p.name,brand:p.brand,unit:'ml',portion_grams:p.serving_g,
 kcal:p.kcal_per_100g,protein:p.protein_per_100g,carbs:p.carbs_per_100g,fat:p.fat_per_100g
}));
const index=commandIndex([...foods,...drinks]);
const measure=/\b(\d+(?:\.\d+)?)\s*(kg|kilograms?|g|grams?|gr|ml|millilitres?|milliliters?|l|litres?|liters?)\b/gi;
const stop=(message,status='clarify')=>({status,message,options:[]});
const oneFood=()=>stop('Please log one food at a time.','unsupported');

function unpackRequest(text){
 // Strip conversational wrappers only at the edges. Keep "Lunch Bar", "with
 // cheese" and other words that are part of the actual catalogue name.
 let phrase=text.trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 const prefix=/^(?:hey gym\s*iq|gym\s*iq|giq|please|quick log|can you|could you|would you|will you|can i|help me|i(?:['’]d| would) like (?:you )?to|i(?:['’]ve| have)?(?: just)? (?:ate|eaten|had|finished)|i want to|i need to|i had|find|search for|search|show me|look up|put|me|some|about|approximately|roughly|around|add|log|record|track|today|for me|to (?:my )?(?:food diary|calorie bank))[\s,:]+/i;
 while(!index.exact(phrase)&&prefix.test(phrase))phrase=phrase.replace(prefix,'');
 const end=/(?:\s+|,\s*)(?:please|today|for me|(?:to|into|in) (?:my |the )?(?:food diary|diary|calorie (?:bank|book)))$/i;
 while(end.test(phrase))phrase=phrase.replace(end,'');
 const meal=phrase.match(/(?:\s+|,\s*)(?:for|at|as|to|in) (?:my |a )?(breakfast|lunch|snack|dinner|supper)(?: today)?$/i)
   ||phrase.match(/^(?:for |my )?(breakfast|lunch|snack|dinner|supper)(?:\s*[:,]\s*| was | i (?:ate|had) | (?=\d))/i)
   ||(!index.exact(phrase.replace(measure,' ').trim())&&phrase.match(/\s+(breakfast|lunch|snack|dinner|supper)$/i));
 if(meal)phrase=phrase.replace(meal[0],'').trim();
 while(end.test(phrase))phrase=phrase.replace(end,'');
 while(!index.exact(phrase)&&prefix.test(phrase))phrase=phrase.replace(prefix,'');
 const slot=meal?.[1]?.toLowerCase()||'snack';
 return {phrase,slot:slot==='supper'?'dinner':slot};
}

function matchingFoods(query,volume){
 if(volume)return searchFoods(drinks,query,12);
 const alias=index.exact(query);
 if(alias)return alias.filter(f=>f.unit!=='ml');
 // The cooked carrot record describes boiled, drained carrots.
 if(/^(?:boiled carrots?|carrots? boiled)$/i.test(query))query='cooked carrot';
 const dryGrain=/\b(rice|pasta|noodles?|oats?|grains?)\b/i.test(query);
 query=query.replace(/\buncooked\b/gi,dryGrain?'dry':'raw');
 if(dryGrain)query=query.replace(/\braw\b/gi,'dry');
 const candidates=basicFoodMatches(foods,query)??searchFoods(foods,query,40);
 const processed=/\b(chips?|crisps?|fries|fried|cake|pie|biscuits?|cookies?|candy|candied|battered|breaded|juice|sauce)\b/i;
 const minced=/\b(mince|minced|ground)\b/i;
 const state=/\b(raw|dry|cooked|boiled|baked|roasted|grilled|microwaved)\b/i.exec(query)?.[1]?.toLowerCase();
 return candidates.filter(f=>{
  if(!processed.test(query)&&processed.test(f.name)&&!/^baked beans?$/i.test(query)&&
     !f.brand&&f.name.toLowerCase()!==query.toLowerCase())return false;
  if(!minced.test(query)&&minced.test(f.name))return false;
  if(!state)return true;
  const label=[f.name,...(f.synonyms||[])].join(' ').toLowerCase();
  if(state==='raw'||state==='dry')return new RegExp('\\b'+state+'\\b').test(label)&&!/\b(cooked|boiled|roasted|grilled|baked)\b/i.test(f.name);
  return new RegExp('\\b'+(state==='cooked'?'(?:cooked|boiled|roasted|grilled|baked|microwaved)':state)+'\\b').test(label)&&!/\b(raw|dry)\b/i.test(f.name);
 }).slice(0,12);
}

export function prepareQuickCommand(text,{day=localDay()}={}) {
 const original=String(text||'').trim();
 if(!validQuickCommandDay(day))return stop('Choose a valid past or current day in the food diary.');
 if(!original)return stop('Say or type a food name. You can add the amount later.');
 if(/\b(remove|delete|subtract|cancel|replace|change|undo|erase|don['’]?t|do not|not|never|minus|negative)\b/i.test(original))
   return stop('Use your food diary to change or remove an entry.','unsupported');
 if(/\b(yesterday|tomorrow|last night|last week|previous|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(original))
   return stop('Choose the day in your food diary first.','unsupported');
 if(day!==localDay()&&/\btoday\b/i.test(original))return stop('This diary is showing a different day. Choose today in the diary to log for today.');
 if(/[+\-−]\s*\d|\d\s*,\s*\d|\b\d+\.\d{3,}\b|(?:^|\s)\.\d+|\b\d*\.\d+\s+(?:whole\s+)?(?:bananas?|apples?|oranges?|peaches?|pears?|plums?|kiwis?)\b/i.test(original))
   return stop('Enter a positive amount without signs or ambiguous separators.');

 const {phrase,slot}=unpackRequest(normalizeMeasures(original));
 if(phrase.length>160)return stop('Try a shorter command with just the food, amount and meal.');
 const known=index.exact(phrase);
 const quantities=known?[]:[...phrase.matchAll(measure)];
 let query=phrase;
 if(quantities.length){
   query=phrase.replace(quantities[0][0],' ').replace(/\s+/g,' ').trim().replace(/^of\s+/i,'');
 }
 query=query.replace(/^a portion of\s+/i,'').replace(/\bcocacola\b/gi,'coca cola');
 query=query.replace(/^mac (?:and|&) cheese$/i,'macaroni and cheese');
 query=query.replace(/^[,\s]+|[,\s]+$/g,'');
 const exact=known||index.exact(query);
 if(!exact&&(quantities.length>1||/\b(and|plus|with)\b/i.test(query)||/[&+]/.test(query)))return oneFood();
 if(!query)return stop('Which food did you have?');
 const unit=quantities[0]?.[2].toLowerCase();
 const volume=!!unit&&/^(?:ml|millil|l)/.test(unit);
 const amount=unit?Number(quantities[0][1])*(/^(?:k|l)/.test(unit)?1000:1):null;
 if(unit&&(!Number.isFinite(amount)||amount<1||amount>(volume?3000:1500)))
   return stop(volume?'Choose between 1 and 3,000 ml.':'Choose a weight between 1 and 1,500 grams.');
 if(!unit&&!known){
   const fruit=query.match(/^(one|two|three|four|five|a|an|1|2|3|4|5)\s+(?:whole\s+)?(bananas?|apples?|oranges?|peaches?|pears?|plums?|kiwis?)$/i);
   const name=fruit?.[2].toLowerCase().replace(/^peaches$/,'peach').replace(/s$/,'');
   const count=fruit&&({one:1,a:1,an:1,two:2,three:3,four:4,five:5}[fruit[1].toLowerCase()]||Number(fruit[1]));
   const portion=fruit?{id:wholeFruit[name].id,grams:wholeFruit[name].grams*count}:householdPortion(query);
   if(portion){
     const item=foods.find(f=>f.id===portion.id);
     return {status:'ready',message:'Estimated portion. Check the grams before saving.',slot,day,grams:portion.grams,
       estimatedPortion:true,options:[option(item,portion.grams)]};
   }
   if(/^(?:[1-6]|an?|one|two|three|four|five|six) eggs?$/i.test(query))
     return stop('How were the eggs prepared? Try “two boiled eggs” or add a weight in grams.');
 }
 if(exact&&unit&&volume!==(exact[0].unit==='ml'))return stop(volume?'Use grams for this food.':'Use millilitres for this drink.');
 query=query.replace(/['’]/g,'').replace(/\bminced meat\b/gi,'mince').replace(/\bminced\b/gi,'mince');
 let candidates=exact||matchingFoods(query,volume);
 const counted=!unit&&/^(?:one|two|three|four|five|six|[1-6]) (carrots?|carots?|carrotts?|karrots?)$/i.test(query);
 if(counted)candidates=basicFoodMatches(foods,'carrot');
 let suggestion='';
 if(!exact){
   const choices=basicFoodMatches(foods,query)?[]:index.alternatives(query);
   const matches=choices.map(name=>({name,items:matchingFoods(name,volume)})).filter(c=>c.items.length);
   if(matches.length){
     // Several similar spellings can be plausible. Show their actual records
     // and always make the user pick rather than silently selecting one.
     const possible=new Map();
     for(const m of matches)for(const food of m.items)possible.set(food.id,food);
     for(const food of candidates)possible.set(food.id,food);
     candidates=[...possible.values()].slice(0,12);
     if(matches.length===1&&!counted)suggestion=matches[0].name;
   }
 }
 if(!unit&&!candidates.length)candidates=matchingFoods(query,true);
 if(!candidates.length)return stop('No matching food found. Try the brand or a shorter food name.');
 const isDrink=candidates[0].unit==='ml';
 const prompt=counted?'Choose raw or cooked, then enter the total weight for all the carrots.':amount?'Check the portion before saving.':'Choose a '+(isDrink?'drink':'food')+' and enter the amount or use a suggested portion.';
 return {status:!amount?'clarify':candidates.length===1?'ready':'choose',slot,day,query,
   message:suggestion?'Did you mean “'+suggestion+'”? '+prompt:prompt,
   ...(isDrink?{ml:amount}:{grams:amount}),unit:isDrink?'ml':'g',options:candidates.map(f=>option(f,amount))};
}

export async function executeQuickCommand({client,foodId,grams,ml,slot='snack',requestId,day}) {
 const drink=drinks.find(d=>d.id===foodId);
 if(drink){
   const kcal=Math.round(drink.kcal*ml/100);
   if(grams!=null||!Number.isFinite(ml)||ml<1||ml>3000||kcal<1||kcal>10000||!slots.includes(slot)||!requestId||!validQuickCommandDay(day))throw Error('Check the drink, amount and diary date.');
   const macros=Object.fromEntries(['protein','carbs','fat'].map(k=>[k,Math.round(drink[k]*ml)/100]));
   const {error}=await client.rpc('log_nutrition_product',{p_id:requestId,p_day:day,p_slot:slot,p_name:(drink.name+' ('+ml+' ml)').slice(0,100),p_kcal:kcal,p_macros:macros});
   if(error)throw Error(error.message||'Could not save this drink.');
   if(typeof window!=='undefined')window.dispatchEvent(new Event('gymiq-coach-updated'));
   return {id:requestId,day,slot,name:drink.name,ml};
 }
 const food=foods.find(item=>item.id===foodId);
 if(ml!=null||!food||!Number.isFinite(grams)||grams<1||grams>1500||!slots.includes(slot)||!requestId||!validQuickCommandDay(day))throw Error('Check the food, date and weight before saving.');
 const {error}=await client.rpc('log_nutrition_food',{p_id:requestId,p_day:day,p_slot:slot,p_name:food.name,p_items:[{food_id:food.id,grams}],p_kcal:null});
 if(error)throw Error(error.message||'Could not save this food. Please try again.');
 if(typeof window!=='undefined')window.dispatchEvent(new Event('gymiq-coach-updated'));
 return {id:requestId,day,slot,name:food.name,grams};
}

function option(food,amount){
 const grams=amount??100;
 return {portion:food.portion_grams,unit:food.unit||'g',id:food.id,name:food.name,kcalPer100:food.kcal,kcal:Math.round(food.kcal*grams/100),protein:Math.round(food.protein*grams/100),carbs:Math.round(food.carbs*grams/100),fat:Math.round(food.fat*grams/100)};}
