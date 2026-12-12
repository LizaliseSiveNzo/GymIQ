import { useEffect, useMemo, useRef, useState } from 'react';
import FoodPicker from './FoodPicker.jsx';
import { localDay, SLOTS } from '../../../../supabase/functions/_shared/nutrition/planner.js';
import {photoMealTotals} from '../../lib/photoMealTotals.js';
import './mealScanSheet.css';

function likelySlot(hour) {
  if (hour >= 5 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 16) return 'lunch';
  if (hour >= 16 && hour < 22) return 'dinner';
  return 'snack';
}

export default function MealScanSheet({ preview, busy, items = [], foods = [], error, defaultDay, onClose, onPatch, onAdd, onRemove, onSave }) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [picker, setPicker] = useState(false);
  const [day, setDay] = useState(defaultDay || localDay());
  const [slot, setSlot] = useState(() => likelySlot(new Date().getHours()));
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);

  const totals = useMemo(() => photoMealTotals(items,foods), [items, foods]);
  const shown = value => value === null ? '—' : Math.round(value).toLocaleString();
  const firstUnmatched = items.findIndex(f => !foods.some(food => food.id === f.food_id));
  useEffect(()=>{if(!busy&&!error&&firstUnmatched!==-1)setEditing(true);},[busy,error,firstUnmatched]);

  const withKcal = items.map((f) => {
    const food = foods.find((x) => x.id === f.food_id);
    const kcal = photoMealTotals([f],food?[food]:[]).kcal;
    return { ...f, kcal };
  });

  const mealName = items
    .filter((f) => f.food_id)
    .map((f) => String(f.name||'').replace(/·.*$/, '').trim())
    .filter(Boolean)
    .slice(0, 4)
    .join(', ') || 'Your meal';

  const needsMatch = firstUnmatched !== -1;
  const needsPortion = items.some((f) => !Number.isFinite(Number(f.grams)) || Number(f.grams) < 1 || Number(f.grams) > 1500);
  const hasItems = items.length > 0 && items.every((f) => foods.some((food) => food.id === f.food_id) && Number.isFinite(Number(f.grams)) && Number(f.grams) >= 1 && Number(f.grams) <= 1500);

  async function handleSave() {
    if (saveLock.current || !hasItems || !day) return;
    saveLock.current = true;
    setSaving(true);
    try { await onSave(day, slot); } finally { saveLock.current = false; setSaving(false); }
  }

  return (
    <div className="meal-scan" role="dialog" aria-modal="true" aria-label="Meal scan results">
      <img src={preview} alt="" className="meal-scan-photo" />

      {busy && (
        <div className="meal-scan-busy">
          <span className="meal-scan-line" aria-hidden="true" />
          <p>Analyzing your meal…</p>
        </div>
      )}

      {!busy && error && (
        <div className="meal-scan-error">
          <h2>Couldn't analyse that photo</h2>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={onClose}>Try another photo</button>
        </div>
      )}

      {!busy && !error && (
        <div className={`meal-scan-sheet${expanded ? ' is-expanded' : ''}`}>
          <button type="button" className="meal-scan-handle" onClick={() => setExpanded((e) => !e)} aria-label={expanded ? 'Collapse results' : 'Expand results'}>
            <span aria-hidden="true" />
          </button>

          <div className="meal-scan-scroll">
            <h2 className="meal-scan-title">{mealName}</h2>

            <div className="meal-scan-hero">
              <div className="meal-scan-kcal"><strong>{shown(totals.kcal)}</strong><span>kcal</span></div>
              <div className="meal-scan-macros">
                <span className="ms-macro ms-carbs"><b>{shown(totals.carbs)}{totals.carbs===null?'':'g'}</b><i>carbs</i></span>
                <span className="ms-macro ms-protein"><b>{shown(totals.protein)}{totals.protein===null?'':'g'}</b><i>protein</i></span>
                <span className="ms-macro ms-fat"><b>{shown(totals.fat)}{totals.fat===null?'':'g'}</b><i>fat</i></span>
              </div>
            </div>
            <p className="meal-scan-estimate">Estimates from the photo — check and adjust.</p>
            {needsMatch && <p className="meal-scan-estimate">Choose a match for each identified food to calculate calories and macros.</p>}
            {needsPortion && <p className="meal-scan-estimate">Enter a portion between 1 and 1,500 g for each item.</p>}

            <div className="meal-scan-items">
              {withKcal.map((f, i) => (
                <div className="meal-scan-item" key={i}>
                  {editing ? (
                    <div className="ms-edit">
                      <FoodPicker key={`${i}-${i===firstUnmatched}`} foods={foods} value={f.food_id} initialOpen={i===firstUnmatched} initialQuery={i===firstUnmatched?String(f.name||''):''} onChange={(id) => { const food = foods.find((x) => x.id === id); onPatch(i, { food_id: id, name: food?.name || f.name, estimated: false }); }} />
                      <label className="ms-grams"><input type="number" inputMode="decimal" min="1" max="1500" step="1" value={f.grams} onChange={(e) => onPatch(i, { grams: Math.max(0, Number(e.target.value) || 0) })} />g</label>
                      <button type="button" className="ms-remove" aria-label={`Remove ${f.name}`} onClick={() => onRemove(i)}>×</button>
                    </div>
                  ) : (
                    <>
                      <span className="ms-item-name">{f.name}{!f.food_id && <em>choose match</em>}</span>
                      <span className="ms-item-portion">{f.grams}g</span>
                      <span className="ms-item-kcal">{f.kcal===null?'—':`${Math.round(f.kcal)} kcal`}</span>
                    </>
                  )}
                </div>
              ))}
              {editing && <button type="button" className="btn btn-ghost ms-add" onClick={() => onAdd(foods[0]?.id)}>+ Add item</button>}
            </div>
          </div>

          <div className="meal-scan-actions">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => setEditing((e) => !e)}>{editing ? 'Done' : 'Edit results'}</button>
            <button type="button" className="btn btn-primary" disabled={!hasItems || saving} onClick={() => setPicker((p) => !p)}>Log meal</button>
          </div>

          {picker && (
            <div className="meal-scan-picker">
              <label>Day<input type="date" disabled={saving} value={day} max={localDay()} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
              <label>Meal<select disabled={saving} value={slot} onChange={(e) => setSlot(e.target.value)}>{SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
              <button type="button" className="btn btn-primary" disabled={saving || !hasItems || !day || day > localDay()} onClick={handleSave}>{saving ? 'Logging…' : 'Confirm & log to food diary'}</button>
            </div>
          )}
        </div>
      )}

      <button type="button" className="meal-scan-close" disabled={saving} onClick={onClose} aria-label="Close and retake">✕</button>
    </div>
  );
}

