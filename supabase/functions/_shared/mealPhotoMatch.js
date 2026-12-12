// A photo suggestion must not silently become an unrelated catalogue item.
const SYNONYMS = {
  'ground beef': 'beef mince', 'mince meat': 'beef mince', 'minced beef': 'beef mince',
  'scallion': 'spring onion', 'scallions': 'spring onion', 'green onion': 'spring onion',
  'capsicum': 'pepper', 'bell pepper': 'pepper', 'courgette': 'zucchini', 'cilantro': 'coriander',
};

export function normalizePhotoName(name) {
  return String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/·.*$/, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function singularize(word) {
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(ches|shes|xes|zes)$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('s') && !/(ss|us|is)$/.test(word) && word.length > 3) return word.slice(0, -1);
  return word;
}

export function matchPhotoFood(name, foods) {
  const input = normalizePhotoName(name);
  if (!input) return null;
  const target = SYNONYMS[input] || input;
  // Keep preparation words when comparing the complete catalogue name.
  // Reordered identical words are safe; missing or changed words remain ambiguous.
  const full = value => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean).map(singularize).sort().join(' ');
  const fullTarget=full(SYNONYMS[input] || name);
  const fullMatches=foods.filter(food=>full(food.name)===fullTarget);
  if(fullMatches.length===1)return fullMatches[0];
  if(fullMatches.length>1)return null;
  const exact = foods.filter(food => normalizePhotoName(food.name) === target);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const singular = target.split(' ').map(singularize).join(' ');
  const matches = foods.filter(food => normalizePhotoName(food.name).split(' ').map(singularize).join(' ') === singular);
  return matches.length === 1 ? matches[0] : null;
}

export function matchPhotoProduct(name, brand, products) {
  const input = normalizePhotoName(name), brandName = normalizePhotoName(brand);
  if (!input) return null;
  const matches = products.filter(product => {
    const productName = normalizePhotoName(product.name), productBrand = normalizePhotoName(product.brand);
    // Both the full product and any visible brand must agree. Never match a shared word alone.
    return productName === input && (!brandName || brandName === productBrand);
  });
  return matches.length === 1 ? matches[0] : null;
}

export function labelCalories(nutrition) {
  if (!nutrition || nutrition.basis !== '100' || !['g', 'ml'].includes(nutrition.unit) || !['kcal', 'kJ'].includes(nutrition.energy_unit)) return null;
  if (nutrition.energy_value == null || nutrition.energy_value === '') return null;
  const energy = Number(nutrition.energy_value);
  if (!Number.isFinite(energy) || energy <= 0) return null;
  const kcal = nutrition.energy_unit === 'kJ' ? energy / 4.184 : energy;
  return kcal <= 1000 ? Math.round(kcal * 10) / 10 : null;
}

