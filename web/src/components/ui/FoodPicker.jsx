import { useMemo, useState } from 'react';
import { searchFoods, groupFoods } from '../../lib/foodSearch.js';
import FoodImage from './FoodImage.jsx';
import './foodPicker.css';

const BROWSE_PREVIEW_SIZE = 5;

export function FoodPickerGroup({ group, expanded, onToggle, onPick }) {
  const canExpand = group.foods.length > BROWSE_PREVIEW_SIZE;
  const visibleFoods = expanded ? group.foods : group.foods.slice(0, BROWSE_PREVIEW_SIZE);
  return (
    <div>
      <div className="food-picker-group">{group.label}</div>
      {visibleFoods.map((f) => (
        <button type="button" key={f.id} className="food-picker-item" onClick={() => onPick(f.id)}>
          <FoodImage foodId={f.id} /><span>{f.name}</span>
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
export default function FoodPicker({ foods, value, onChange, initialOpen = false, initialQuery = '' }) {
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(initialOpen);
  const [expandedGroups, setExpandedGroups] = useState({});
  const selected = foods.find((f) => f.id === value);
  const searching = query.trim().length > 0;
  const results = useMemo(() => open && searching ? searchFoods(foods, query) : [], [foods, open, query, searching]);
  const groups = useMemo(() => open && !searching ? groupFoods(foods) : [], [foods, open, searching]);

  function pick(id) { onChange(id); setOpen(false); setQuery(''); }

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
            placeholder="Search foods…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="food-picker-list">
            {searching ? (
              results.length
                ? results.map((f) => (
                    <button type="button" key={f.id} className="food-picker-item" onClick={() => pick(f.id)}>
                      <FoodImage foodId={f.id} /><span>{f.name}</span>
                    </button>
                  ))
                : <p className="subtle" style={{ margin: 8 }}>No matches for “{query}”.</p>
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
