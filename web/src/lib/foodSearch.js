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
  ['other', 'Other'],
];

// Name-keyword → category classifier. Works for current + future foods.
const KEYWORDS = [
  ['meat_fish', /\b(chicken|turkey|beef|pork|lamb|mutton|goat|venison|sausage|tuna|fish|salmon|mince|sirloin|thigh|fillet|steak|roast|bacon|egg)\b/i],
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
      return {
        food,
        name,
        baseName: name.split(/\s*[·,]/, 1)[0].trim(),
        synonyms: (food.synonyms || []).map(searchTerms),
        category: normalizeFood(foodCategory(food)),
        processed: processed.test(name),
      };
    }));
  }
  return searchIndexes.get(foods);
}

function matchScore({ name, synonyms, category }, query, tokens) {
  if (name === query) return 100;
  if (synonyms.includes(query)) return 90;
  if (name.startsWith(query)) return 80;
  if (name.includes(query) || synonyms.some(s => s.includes(query))) return 60;
  const matchesToken = token => name.includes(token) || category.includes(token)
    || synonyms.some(s => s.includes(token));
  return tokens.every(matchesToken) ? 40 : -1;
}

export function searchFoods(foods, query, limit = 40) {
  const q = searchTerms(query);
  if (!q) return [];
  const tokens = q.split(' ').filter(Boolean);
  const wantsProcessed = processed.test(q);
  const scored = [];
  for (const entry of searchIndex(foods)) {
    let score = matchScore(entry, q, tokens);
    if (score < 0) continue;

    // Prefer the basic ingredient while keeping processed variants available.
    if (tokens.length === 1 && entry.baseName === q) score += 15;
    if (!wantsProcessed && entry.processed) score -= 30;
    // In South African usage plain "mince" commonly means beef.
    if (q === 'mince' && /\bbeef\b/.test(entry.name)) score += 8;
    scored.push({ food: entry.food, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.food);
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
