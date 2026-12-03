import { useEffect, useState } from 'react';
import {labelCalories} from '../../../../supabase/functions/_shared/mealPhotoMatch.js';
import './productScanSheet.css';

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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

export default function ProductScanSheet({ preview, product, onClose, onLog }) {
  const [servings, setServings] = useState(1);
  const [customAmount, setCustomAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState(product?.name || '');
  const [calories, setCalories] = useState(product?.kcal_per_100g == null ? '' : String(product.kcal_per_100g));
  const [energyUnit, setEnergyUnit] = useState('kcal');

  const unit = product?.unit || 'g';
  const per100 = labelCalories({basis:'100',unit,energy_value:calories,energy_unit:energyUnit});
  const validCalories = per100 !== null;
  const servingG = Number(product?.serving_g) > 0 ? Number(product.serving_g) : 100;
  const usingCustom = customAmount.trim() !== '';
  const grams = usingCustom ? (Number(customAmount) || 0) : servingG * servings;
  const kcal = validCalories ? Math.round(per100 * grams / 100) : 0;
  const shownKcal = useCountUp(kcal);
  const macro = (v) => (v != null && per100 === Number(product?.kcal_per_100g) ? Math.round(v * grams / 100) : null);

  async function log() {
    if (!name.trim() || !validCalories || !Number.isFinite(grams) || grams <= 0 || grams > 3000 || kcal < 1 || kcal > 10000) { setError('Check the name, label calories and amount.'); return; }
    setSaving(true);
    try { await onLog({ name: `${name.trim()} (${grams} ${unit})`.slice(0, 100), kcal }); }
    catch (e) { setError(e.message); setSaving(false); }
  }

  return (
    <div className="product-scan" role="dialog" aria-modal="true" aria-label="Product result">
      <img src={preview} alt="" className="product-scan-photo" />
      <div className="product-sheet">
        <div className="product-sheet-handle" aria-hidden="true" />
        <h2>Check your product</h2>
        {product.brand && <p className="subtle">{product.brand}</p>}
        <div className="product-custom"><label>Product name<input type="text" maxLength="100" value={name} onChange={(e) => setName(e.target.value)} /></label></div>
        <div className="product-hero"><div><strong>{validCalories ? shownKcal.toLocaleString() : '—'}</strong><span>kcal</span></div></div>
        <div className="product-macros">
          {macro(product.carbs_per_100g) != null && <span><b>{macro(product.carbs_per_100g)}g</b><i>carbs</i></span>}
          {macro(product.protein_per_100g) != null && <span><b>{macro(product.protein_per_100g)}g</b><i>protein</i></span>}
          {macro(product.fat_per_100g) != null && <span><b>{macro(product.fat_per_100g)}g</b><i>fat</i></span>}
        </div>
        <p className="subtle">{product.source}. Check the name and nutrition against the package before logging.</p>
        <div className="product-custom"><label>Energy per 100 {unit}<span className="product-energy-input"><input type="number" inputMode="decimal" min="0.1" max={energyUnit === 'kJ' ? 4184 : 1000} step="0.1" value={calories} placeholder="Enter from the label" onChange={(e) => setCalories(e.target.value)} /><select aria-label="Energy unit" value={energyUnit} onChange={(e) => setEnergyUnit(e.target.value)}><option value="kcal">kcal</option><option value="kJ">kJ</option></select></span></label></div>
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
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="product-actions">
          <button type="button" className="btn btn-primary" disabled={saving || !name.trim() || !validCalories || kcal < 1} onClick={log}>{saving ? 'Logging…' : 'Log to diary'}</button>
        </div>
      </div>
      <button type="button" className="product-close" onClick={onClose} aria-label="Close">✕</button>
    </div>
  );
}

