import { useEffect, useRef, useState } from 'react';
import {labelCalories} from '../../../../supabase/functions/_shared/mealPhotoMatch.js';
import {SLOTS,localDay} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import './productScanSheet.css';

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function productMacroPerPortion(value, amount) {
  if (value == null || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 100 && Number.isFinite(amount) && amount > 0
    ? Math.round(number * amount) / 100 : null;
}

function useCountUp(target, duration = 1100) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reduceMotion()) { setValue(target); return; }
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

export default function ProductScanSheet({ preview, product, defaultDay, maxDay, onClose, onLog }) {
  const [servings, setServings] = useState(1);
  const [customAmount, setCustomAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState(product?.name || '');
  const [calories, setCalories] = useState(product?.kcal_per_100g == null ? '' : String(product.kcal_per_100g));
  const [energyUnit, setEnergyUnit] = useState('kcal');
  const [day, setDay] = useState(() => defaultDay || localDay());
  const [slot, setSlot] = useState('snack');
  const [labelMacros, setLabelMacros] = useState(() => Object.fromEntries(['protein','carbs','fat'].map(key=>[key,product?.[`${key}_per_100g`] == null?'':String(product[`${key}_per_100g`])])));
  const requestId = useRef(null);
  const logging = useRef(false);

  const unit = product?.unit || 'g';
  const per100 = labelCalories({basis:'100',unit,energy_value:calories,energy_unit:energyUnit});
  const validCalories = per100 !== null;
  const servingG = Number(product?.serving_g) > 0 ? Number(product.serving_g) : 100;
  const usingCustom = customAmount.trim() !== '';
  const grams = usingCustom ? (Number(customAmount) || 0) : servingG * servings;
  const kcal = validCalories ? Math.round(per100 * grams / 100) : 0;
  const shownKcal = useCountUp(kcal);
  const macro = (key) => {
    return productMacroPerPortion(labelMacros[key],grams);
  };

  async function log() {
    if(logging.current)return;
    if (!name.trim() || !validCalories || !Number.isFinite(grams) || grams <= 0 || grams > 3000 || kcal < 1 || kcal > 10000 || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day>(maxDay||localDay())) { setError('Check the name, label calories, amount and date.'); return; }
    if(Object.values(labelMacros).some(value=>value.trim()!==''&&(!Number.isFinite(Number(value))||Number(value)<0||Number(value)>100))){setError('Check label nutrients: each must be between 0 and 100 g per 100.');return;}
    const product_macros=Object.fromEntries(['protein','carbs','fat'].map(key=>[key,macro(key)]));
    logging.current=true;
    setSaving(true);
    try { requestId.current ||= crypto.randomUUID(); await onLog({ name: `${name.trim()} (${grams} ${unit})`.slice(0, 100), kcal, day, slot, requestId:requestId.current, ...(Object.values(product_macros).some(v=>v!==null)?{product_macros}:{}) }); }
    catch (e) { setError(e.message); setSaving(false); logging.current=false; }
  }

  return (
    <div className="product-scan" role="dialog" aria-modal="true" aria-label="Product result">
      <img src={preview} alt="" className="product-scan-photo" />
      <div className="product-sheet">
        <div className="product-sheet-handle" aria-hidden="true" />
        <h2>Check your product</h2>
        {product.brand && <p className="subtle">{product.brand}</p>}
        <fieldset className="product-fields" disabled={saving}>
        <div className="product-custom"><label>Product name<input type="text" maxLength="100" value={name} onChange={(e) => setName(e.target.value)} /></label></div>
        <div className="product-hero"><div><strong>{validCalories ? shownKcal.toLocaleString() : '—'}</strong><span>kcal</span></div></div>
        <div className="product-macros">
          {macro('carbs') != null && <span><b>{macro('carbs')}g</b><i>carbs</i></span>}
          {macro('protein') != null && <span><b>{macro('protein')}g</b><i>protein</i></span>}
          {macro('fat') != null && <span><b>{macro('fat')}g</b><i>fat</i></span>}
        </div>
        <p className="subtle">{product.source}. Check the name and nutrition against the package before logging.</p>
        <div className="product-custom"><label>Energy per 100 {unit}<span className="product-energy-input"><input type="number" inputMode="decimal" min="0.1" max={energyUnit === 'kJ' ? 4184 : 1000} step="0.1" value={calories} placeholder="Enter from the label" onChange={(e) => setCalories(e.target.value)} /><select aria-label="Energy unit" value={energyUnit} onChange={(e) => setEnergyUnit(e.target.value)}><option value="kcal">kcal</option><option value="kJ">kJ</option></select></span></label></div>
        <details className="product-nutrients" open><summary>Check nutrients per 100 {unit}</summary><p className="subtle">Check these against the label. Leave a value blank if unknown.</p><div className="product-nutrient-grid">{['protein','carbs','fat'].map(key=><label key={key}>{key[0].toUpperCase()+key.slice(1)} (g)<input type="number" inputMode="decimal" min="0" max="100" step="0.1" value={labelMacros[key]} onChange={e=>setLabelMacros(current=>({...current,[key]:e.target.value}))}/></label>)}</div></details>
        <div className="product-servings">
          <div className="product-serving-info">
            <strong>{product.serving_desc || (product.serving_g ? '1 serving' : 'Amount')}</strong>
            <span>≈ {servingG} {unit}</span>
          </div>
          <div className="product-stepper">
            <button type="button" aria-label="Fewer servings" onClick={() => setServings((s) => Math.max(1, s - 1))} disabled={servings <= 1}>−</button>
            <span aria-live="polite">{servings}</span>
            <button type="button" aria-label="More servings" onClick={() => setServings((s) => Math.min(20, s + 1))}>+</button>
          </div>
        </div>
        <div className="product-custom">
          <label>Exact amount ({unit})
            <input type="number" inputMode="decimal" min="0.1" max="3000" step="0.1" value={customAmount} placeholder={`${servingG * servings}`} onChange={(e) => setCustomAmount(e.target.value)} />
          </label>
        </div>
        <div className="product-destination"><label>Day<input type="date" value={day} max={maxDay||localDay()} onChange={e=>setDay(e.target.value)}/></label><label>Meal<select value={slot} onChange={e=>setSlot(e.target.value)}>{SLOTS.map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select></label></div>
        </fieldset>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="product-actions">
          <button type="button" className="btn btn-primary" disabled={saving || !name.trim() || !validCalories || kcal < 1} onClick={log}>{saving ? 'Logging…' : 'Log to diary'}</button>
        </div>
      </div>
      <button type="button" className="product-close" onClick={onClose} disabled={saving} aria-label="Close">✕</button>
    </div>
  );
}

