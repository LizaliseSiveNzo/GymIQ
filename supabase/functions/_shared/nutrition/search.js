// Food search + category helpers. Pure functions (no imports) so they stay
// testable; the catalog is passed in by the caller.

export const FOOD_CATEGORIES = [
  ['meat_fish', 'Meat & fish'],
  ['fruit', 'Fruit'],
  ['vegetable', 'Vegetables'],
  ['grain', 'Grains & starches'],
  ['dairy_egg', 'Dairy & eggs'],
  ['legume', 'Legumes'],
  ['nut_seed', 'Nuts & seeds'],
  ['oil_fat', 'Oils & fats'],
  ['snack', 'Snacks & sweets'],
  ['product', 'South African products'],
  ['junk', 'Takeaways & treats'],
  ['other', 'Other'],
];

// Name-keyword → category classifier. Works for current + future foods.
const KEYWORDS = [
  ['meat_fish', /\b(chicken|turkey|beef|pork|lamb|mutton|goat|venison|sausage|tuna|fish|salmon|mince|sirloin|thigh|fillet|steak|roast|bacon)\b/i],
  ['fruit', /\b(banana|apple|orange|strawberr|blueberr|grapes|mango|pineapple|watermelon|peach|pear|kiwi|fruit|melon|berry)\b/i],
  ['vegetable', /\b(beetroot|beet|broccoli|carrot|tomato|cucumber|sweet potato|potato|spinach|kale|lettuce|pepper|onion|garlic|cabbage|vegetable|salad|mushroom|zucchini|courgette|aubergine|brinjal|eggplant|pumpkin|butternut)\b/i],
  ['grain', /\b(oats|oat|rice|bread|pasta|noodle|cereal|quinoa|barley|corn|popcorn|rice cake|tortilla|flour|porridge)\b/i],
  ['dairy_egg', /\b(milk|yoghurt|yogurt|cheese|butter|cream|egg|whey)\b/i],
  ['legume', /\b(lentil|bean|chickpea|pea|tofu|soy|hummus|tempeh)\b/i],
  ['nut_seed', /\b(almonds?|nuts?|peanuts?|cashews?|walnuts?|seeds?|chia|flax|sesame|pistachios?|hazelnuts?)\b/i],
  ['oil_fat', /\b(oil|fat|avocado)\b/i],
  ['snack', /\b(chocolate|cake|biscuit|cookie|cracker|sweet|candy|honey|jam|sugar|syrup|ice cream)\b/i],
];

export function foodCategory(food) {
  const name = String(food?.name || '');
  if (food?.category) return food.category;
  for (const [cat, re] of KEYWORDS) if (re.test(name)) return cat;
  return 'other';
}

// Lowercase, strip diacritics (é→e), collapse whitespace.
export function normalizeFood(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Common South African and international names refer to the same ingredient.
// These aliases only rewrite a name: they never replace a missing ingredient
// with a nutritionally different one or change its preparation method.
function searchTerms(text) {
  return normalizeFood(text)
    .replace(/['’]/g,'').replace(/[^a-z0-9%]+/g,' ').trim()
    .replace(/\b(?:minced)\b/g,'mince')
    .replace(/\b(?:mince meat)\b/g,'mince')
    .replace(/\b(?:yogurts?|yoghurts?)\b/g,'yoghurt')
    .replace(/\b(?:chicken (?:breast )?fillets?|chicken breasts)\b/g,'chicken breast')
    .replace(/\b(?:tinned|canned) tuna\b/g,'tuna')
    .replace(/\b(?:egg|breast|fillet|thigh|steak|sausage|burger|sandwich|roll|slice|pancake|waffle|avocado|leek|turnip|bagel|kiwi|plum|mango|chop|wrap|yolk|white|bean|lentil|almond|pea|chip|biscuit|cake|cookie|nut|seed)s\b/g,w=>w.slice(0,-1))
    .replace(/\b(?:peanutbutter)\b/g,'peanut butter')
    .replace(/\b(?:avo|avos)\b/g,'avocado')
    .replace(/\bcoke\b/g,'coca cola')
    .replace(/\bamagwinya\b/g,'vetkoek')
    .replace(/\b(?:millilitres?|milliliters?)\b/g,'ml')
    .replace(/\b(?:minced\s+meat|ground\s+meat)\b/g,'mince')
    .replace(/\bground\s+beef\b/g,'beef mince')
    .replace(/\b(?:baby\s+marrows?|courgettes?|zucchinis?)\b/g,'zucchini')
    .replace(/\b(?:aubergines?|brinjals?|eggplants?)\b/g,'eggplant')
    .replace(/\b(?:spring\s+onions?|green\s+onions?|scallions?)\b/g,'spring onion')
    .replace(/\b(?:rocket|arugula)\b/g,'arugula')
    .replace(/\b(?:coriander\s+leaves|cilantro)\b/g,'cilantro')
    .replace(/\b(?:mielie|mealie)\s+meal\b/g,'maize meal')
    .replace(/\b(?:mielies?|mealies?|sweetcorn|sweet\s+corn)\b/g,'sweet corn')
    .replace(/\b(?:chickpeas?|garbanzo(?:\s+beans?)?)\b/g,'chickpea')
    .replace(/\b(?:beet\s+root|beat\s+root|beetroots?|beets?)\b/g,'beetroot')
    .replace(/\b(potatoes|carrots|apples|tomatoes|onions|peppers|cucumbers|mushrooms|bananas|oranges|pears)\b/g,
      word => ({potatoes:'potato',carrots:'carrot',apples:'apple',tomatoes:'tomato',onions:'onion',peppers:'pepper',cucumbers:'cucumber',mushrooms:'mushroom',bananas:'banana',oranges:'orange',pears:'pear'})[word]);
}

const processed = /\b(chips?|crisps?|fries|fried|cake|pie|biscuits?|cookies?|candy|candied|battered|breaded|juice|sauce)\b/;

// The picker and voice commands pass immutable catalogues. Build the index
// on first search, and let it go when a filtered catalogue is discarded.
const searchIndexes = new WeakMap();

function searchIndex(foods) {
  if (!searchIndexes.has(foods)) {
    searchIndexes.set(foods, foods.map(food => {
      const name = searchTerms(food.name);
      const base = searchTerms(food.name.split(/[·,]/)[0]);
      const aliases = (food.synonyms || []).map(searchTerms);
      const category=foodCategory(food);
      const words=new Set([name,...aliases,searchTerms(food.brand),...(food.tags||[]).map(searchTerms)].join(' ').split(' ').filter(Boolean));
      return {food,name,base,aliases,category,words:[...words],processed:processed.test(name)};
    }));
  }
  return searchIndexes.get(foods);
}

// Only suggest one spelling edit in long words. Keep short names, quantities
// and cooking states exact, so e.g. pap never becomes papaya or a different dish.
const states=/^(?:raw|cooked|dry|fried|grilled|boiled|baked|roasted|smoked|uncooked|steamed)$/;
function near(a,b){
  if(a.length<5||b.length<5||a[0]!==b[0]||Math.abs(a.length-b.length)>1||
    states.test(a)||states.test(b)||!(/^[a-z]+$/.test(a+b)))return false;
  if(a.length>b.length)return near(b,a);
  let i=0;
  while(i<a.length&&a[i]===b[i])i++;
  if(a.length!==b.length)return a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1)||
    (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}

function score(entry,q,tokens,fuzzy){
  const {name,base,aliases,words,category}=entry;
  if(name===q)return 200;
  if(base===q)return 180;
  if(aliases.includes(q))return 175;
  if(tokens.length===1&&q===category)return 60;
  let value=name.startsWith(q+' ')?145:130;
  for(const t of tokens){
    if(words.includes(t))continue;
    if(t.length>=2&&!states.test(t)&&!/\d/.test(t)&&!['pap','egg','pea','ham','nut'].includes(t)
       &&words.some(w=>w.startsWith(t)))value-=25;
    else if(fuzzy&&words.some(w=>near(t,w)))value-=55;
    else return -Infinity;
  }
  if(/\b(?:mince|ground)\b/.test(name)&&!/\b(?:mince|ground)\b/.test(q))return -Infinity;
  if(q==='mince'&&words.includes('beef'))value+=8;
  if(entry.processed&&!processed.test(q))value-=25;
  if(category==='junk'||category==='product')value-=10;
  return value;
}

export function searchFoods(foods,query,limit=40,recent=[]){
  const q=searchTerms(String(query||'').slice(0,160));
  if(!q)return [];
  const tokens=q.split(' ');
  const index=searchIndex(foods);
  const preferred=new Map(recent.map((id,i)=>[id,i]));
  const found=[];
  for(const fuzzy of [false,true]){
    for(const entry of index){
      const rank=score(entry,q,tokens,fuzzy);
      if(Number.isFinite(rank))found.push({food:entry.food,rank});
    }
    if(found.length)break;
  }
  found.sort((a,b)=>b.rank-a.rank||(preferred.get(a.food.id)??Infinity)-(preferred.get(b.food.id)??Infinity));
  return found.slice(0,limit).map(r=>r.food);
}

export function recentFoodIds(rows=[]){
  const counts=new Map();
  for(const row of rows){
    for(const item of row.meal_snapshot?.items||[]){
      if(item.food_id)counts.set(item.food_id,(counts.get(item.food_id)||0)+1);
    }
  }
  return [...counts].sort((a,b)=>b[1]-a[1]).map(([id])=>id);
}

export const canPlan=food=>!food.diary_only&&food.category!=='junk';

export function diaryMatches(foods,terms){
  const rows=new Map();
  for(const term of terms.slice(0,12)){
    if(typeof term!=='string')continue;
    for(const f of searchFoods(foods,term,terms.length>4?1:3)){
      rows.set(f.id,{id:f.id,name:f.name,kcal:f.kcal,protein:f.protein,
        portion_g:f.portion_grams,suitable:f.suitable??canPlan(f)});
    }
  }
  return {matches:[...rows.values()],note:'Values per 100 g. Check names and preparation. Confirm ambiguous choices. Use only suitable foods for planning. Packaged values are estimates.'};
}

// Group foods into the ordered categories for the browse view.
export function groupFoods(foods) {
  const groups = FOOD_CATEGORIES.map(([id, label]) => ({ id, label, foods: [] }));
  const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
  for (const f of foods) {
    const g = byId[foodCategory(f)] || byId.other;
    g.foods.push(f);
  }
  return groups.filter((g) => g.foods.length);
}
