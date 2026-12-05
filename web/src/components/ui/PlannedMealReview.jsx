import {useEffect, useRef, useState} from 'react';
import {mealTotals, SLOTS} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import './plannedMealReview.css';

// Review never changes the plan. A confirmed request uses a stable id so a
// retry cannot produce a second entry after an uncertain connection failure.
export default function PlannedMealReview({meal,day,foods,busy=false,onClose,onConfirm,onAdjust}) {
 const dialog=useRef(null),lock=useRef(false),requestId=useRef(null);
 const [saving,setSaving]=useState(false),[error,setError]=useState('');
 let totals=null;
 try { if(!meal?.name?.trim()||!SLOTS.includes(meal.slot)||!/^\d{4}-\d{2}-\d{2}$/.test(day||'')) throw Error('Check your meal details.'); totals=mealTotals(meal.items,foods); if(!Number.isFinite(totals.kcal)||totals.kcal<1||totals.kcal>10000) throw Error('Check your meal details.'); } catch {/* Keep invalid meals from being logged. */}
 useEffect(()=>{if(dialog.current&&!dialog.current.open)dialog.current.showModal();},[]);
 const disabled=busy||saving;
 const close=()=>{if(!lock.current&&!disabled)onClose();};
 async function confirm(){
  if(lock.current||disabled||!totals)return;
  lock.current=true;setSaving(true);setError('');
  try { requestId.current ||= crypto.randomUUID(); await onConfirm(meal,day,requestId.current); }
  catch(e) { setError(e?.message||'Could not save your meal. Please try again.'); }
  finally { lock.current=false;setSaving(false); }
 }
 return <dialog ref={dialog} className="planned-meal-review" aria-labelledby="planned-meal-review-title" onCancel={event=>{event.preventDefault();close();}}>
  <div className="planned-meal-review-header"><div><span className="planned-meal-review-eyebrow">FOOD DIARY</span><h2 id="planned-meal-review-title">Review meal</h2></div><button type="button" className="planned-meal-review-close" aria-label="Close" disabled={disabled} onClick={close}>×</button></div>
  <h3>{meal?.name}</h3>
  <p className="planned-meal-review-meta">{meal?.slot} · {day}</p>
  <ul className="planned-meal-review-items">{(meal?.items||[]).map((item,index)=><li key={`${item.food_id}-${index}`}><span>{foods.find(food=>food.id===item.food_id)?.name||'Unknown ingredient'}</span><strong>{item.grams} g</strong></li>)}</ul>
  {totals?<p className="planned-meal-review-total"><strong>{Math.round(totals.kcal).toLocaleString()} kcal</strong><span>Estimated · {Math.round(totals.protein)} g protein · {Math.round(totals.carbs)} g carbs · {Math.round(totals.fat)} g fat</span></p>:<p role="alert">This meal needs valid ingredients and portions before it can be logged.</p>}
  <p className="planned-meal-review-note">Confirm only if you ate this meal. Your plan stays unchanged.</p>
  {error&&<p className="inline-error" role="alert">{error}</p>}
  <div className="planned-meal-review-actions"><button type="button" className="btn btn-primary" disabled={disabled||!totals} onClick={confirm}>{saving?'Saving…':'Confirm & log'}</button><button type="button" className="btn btn-secondary" disabled={disabled} onClick={()=>onAdjust(meal)}>Adjust meal</button></div>
 </dialog>;
}
