import { useMemo, useState } from 'react';
import products from '../../../../supabase/functions/_shared/nutrition/saFoods.json';
import { householdPortion, pickerQuery } from '../../lib/householdPortion.js';
import { searchFoods, groupFoods, recentFoodIds } from '../../lib/foodSearch.js';
import FoodImage from './FoodImage.jsx';
import './foodPicker.css';

const BROWSE_PREVIEW_SIZE = 5;

const drinks=products.filter(p=>p.unit==='ml'&&p.kcal_per_100g>0);
function FoodLabel({food}){
 const variant=food.id==='168193'?' · traditional varieties':food.id==='09266'?' · all varieties':'';
 return <><FoodImage foodId={food.id}/><span className="food-result">{food.name}{variant}
   {food.kcal!=null&&<small>{food.category==='product'?'Est. ':''}{Math.round(food.kcal)} kcal / 100 g</small>}</span></>;
}
export function FoodPickerGroup({ group, expanded, onToggle, onPick }) {
  const canExpand = group.foods.length > BROWSE_PREVIEW_SIZE;
  const visibleFoods = expanded ? group.foods : group.foods.slice(0, BROWSE_PREVIEW_SIZE);
  return (
    <div>
      <div className="food-picker-group">{group.label}</div>
      {visibleFoods.map((f) => (
        <button type="button" key={f.id} className="food-picker-item" onClick={() => onPick(f.id)}>
          <FoodLabel food={f}/>
        </button>
      ))}
      {canExpand && (
        <button type="button" className="food-picker-more" aria-expanded={expanded} onClick={onToggle}>
          {expanded ? `Show fewer ${group.label}` : `Show all ${group.foods.length} ${group.label}`}
        </button>
      )}
    </div>
  );
}

// Searchable food picker: a search box over category-grouped foods with
// thumbnails, used instead of a long <select> list.
export default function FoodPicker({ foods, value, onChange, recent, onDrink, onManual, initialOpen = false, initialQuery = '' }) {
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(initialOpen);
  const [expandedGroups, setExpandedGroups] = useState({});
  const selected = foods.find((f) => f.id === value);
  const searching = query.trim().length > 0;
  const preferred=useMemo(()=>recentFoodIds(recent),[recent]);
  const request=pickerQuery(query);
  const portion=searching?householdPortion(query):null;
  const results=useMemo(()=>open&&searching?searchFoods(foods,request.name,40,preferred):[],[foods,request.name,preferred,open,searching]);
  const liquids=onDrink&&searching?searchFoods(drinks,query,6):[];
  const frequent=preferred.map(id=>foods.find(f=>f.id===id)).filter(Boolean).slice(0,5);
  const portionFood=portion&&foods.find(f=>f.id===portion.id);
  const groups = useMemo(() => open && !searching ? groupFoods(foods) : [], [foods, open, searching]);

  function pick(id,grams) { onChange(id,grams); setOpen(false); setQuery(''); }

  return (
    <div className="food-picker">
      <button type="button" className="food-picker-trigger" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <FoodImage foodId={value} />
        <span className="food-picker-trigger-label">{selected ? selected.name : 'Choose an ingredient'}</span>
        <span className="food-picker-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="food-picker-popover">
          <input
            autoFocus
            type="search"
            className="food-picker-search"
            placeholder="Search foods…" aria-label="Search foods and brands"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="food-picker-list">
            {request.grams&&results.length>0&&<div className="food-picker-group">Use {request.grams} g</div>}
            {request.clarify&&<p className="subtle">{request.clarify}</p>}
            {portionFood&&<button type="button" className="food-picker-item" onClick={()=>pick(portion.id,portion.grams)}>
              <span className="food-result">{portionFood.name}<small>Estimated portion · {portion.grams} g</small></span></button>}
            {liquids.map(d=><button type="button" key={d.name} className="food-picker-item" onClick={()=>{setOpen(false);onDrink(d);}}>
              <span className="food-result">{d.name}<small>Drink · {d.kcal_per_100g} kcal / 100 ml</small></span></button>)}
            {!searching&&frequent.length>0&&<FoodPickerGroup group={{label:'Your frequent foods',foods:frequent}} onPick={pick}/>}
            {searching ? (
              results.length
                ? results.map((f) => (
                    <button type="button" key={f.id} className="food-picker-item" onClick={() => pick(f.id,request.grams)}>
                      <FoodLabel food={f}/>
                    </button>
                  ))
                : !portionFood&&!liquids.length&&<div className="food-missing"><strong>No match for “{query}”</strong>
                  <p>Try a shorter name or check the spelling.</p>
                  {onManual&&<button type="button" className="food-picker-more" onClick={()=>onManual(query.trim())}>Enter calories manually →</button>}</div>
            ) : groups.map((g) => (
              <FoodPickerGroup key={g.id} group={g} expanded={!!expandedGroups[g.id]} onPick={pick}
                onToggle={() => setExpandedGroups((current) => ({ ...current, [g.id]: !current[g.id] }))} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
