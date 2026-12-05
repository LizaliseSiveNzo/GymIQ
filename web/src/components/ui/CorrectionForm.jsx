import {useState} from 'react';
import FoodPicker from './FoodPicker.jsx';
import {mealTotals, SLOTS} from '../../../../supabase/functions/_shared/nutrition/planner.js';

export function parseCorrectedProductMacros(values) {
  if (values == null) return null;
  return Object.fromEntries(['protein','carbs','fat'].map(key=>{
    const raw=values[key];
    if(raw==null||String(raw).trim()==='')return [key,null];
    const amount=Number(raw);
    if(!Number.isFinite(amount)||amount<0||amount>3000)throw Error('Nutrients must be between 0 and 3,000 g.');
    return [key,amount];
  }));
}

// Edit a copy of the entry; saving keeps its original id and date in the parent.
export default function CorrectionForm({correcting, setCorrecting, foods, busy, onSave, onCancel}) {
  const [error,setError]=useState('');
  let totals=null;
  if(!correcting.manual)try{totals=mealTotals(correcting.items,foods);}catch{/* Show an estimate when every portion is valid. */}
  const patchItem=(index,patch)=>setCorrecting(value=>({...value,items:value.items.map((item,i)=>i===index?{...item,...patch}:item)}));
  function submit(event){
    event.preventDefault();
    try{
      if(!correcting.name.trim())throw Error('Give the food a name.');
      if(correcting.manual){const kcal=Number(correcting.kcal);if(!Number.isInteger(kcal)||kcal<1||kcal>10000)throw Error('Enter 1–10,000 whole calories.');}
      else {const t=mealTotals(correcting.items,foods);if(t.kcal<1||t.kcal>10000)throw Error('The total must be between 1 and 10,000 calories.');}
      if(correcting.manual&&correcting.product_macros!=null)parseCorrectedProductMacros(correcting.product_macros);
      setError('');onSave(event);
    }catch(e){setError(e.message||'Check your food and portions.');}
  }
  return <>
    <h2>Correct food entry</h2>
    <form onSubmit={submit} className="nutrition-form">
      <fieldset disabled={busy} style={{border:0,padding:0,margin:0,display:'grid',gap:18}}>
        <div className="nutrition-fields">
          <label>Meal or food name<input required maxLength="100" value={correcting.name} onChange={e=>setCorrecting(c=>({...c,name:e.target.value}))}/></label>
          <label>Meal time<select value={correcting.slot} onChange={e=>setCorrecting(c=>({...c,slot:e.target.value}))}>{SLOTS.map(s=><option value={s} key={s}>{s}</option>)}</select></label>
        </div>
        {correcting.manual
          ? <><label>Calories eaten · kcal<input type="number" min="1" max="10000" required step="1" value={correcting.kcal} onChange={e=>setCorrecting(c=>({...c,kcal:e.target.value}))}/></label>{correcting.product_macros!=null&&<><p className="subtle">For the amount eaten: calories and nutrients can be corrected separately. Leave unknown values blank.</p><div className="nutrition-fields">{['protein','carbs','fat'].map(key=><label key={key}>{key[0].toUpperCase()+key.slice(1)} · g<input type="number" inputMode="decimal" min="0" max="3000" step="any" value={correcting.product_macros[key]??''} onChange={e=>setCorrecting(c=>({...c,product_macros:{...c.product_macros,[key]:e.target.value}}))}/></label>)}</div></>}</>
          : <>
              <div className="nutrition-ingredients">{correcting.items.map((item,index)=><div className="nutrition-ingredient" key={index}>
                <span aria-hidden="true">{index+1}</span>
                <div role="group" aria-label={`Ingredient ${index+1}`}><span style={{display:'block',fontSize:'.82rem',marginBottom:8}}>Ingredient {index+1}</span><FoodPicker foods={foods} value={item.food_id} onChange={food_id=>patchItem(index,{food_id})}/></div>
                <label>Grams<input type="number" inputMode="decimal" min="1" max="1500" step="0.1" required value={item.grams} onChange={e=>patchItem(index,{grams:e.target.value})}/></label>
                <button type="button" className="btn btn-ghost" aria-label={`Remove ingredient ${index+1}`} disabled={correcting.items.length===1} onClick={()=>setCorrecting(c=>({...c,items:c.items.filter((_,i)=>i!==index)}))}>×</button>
              </div>)}</div>
              <button type="button" className="btn btn-ghost" disabled={correcting.items.length>=30} onClick={()=>setCorrecting(c=>({...c,items:[...c.items,{food_id:'',grams:''}]}))}>+ Add ingredient</button>
              {totals&&<p className="subtle" role="status">Estimated {Math.round(totals.kcal)} kcal · {Math.round(totals.protein)} g protein · {Math.round(totals.carbs)} g carbs · {Math.round(totals.fat)} g fat</p>}
            </>}
        {error&&<p className="inline-error" role="alert">{error}</p>}
        <div className="launch-actions"><button type="submit" className="btn btn-primary">{busy?'Saving…':'Save correction'}</button><button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button></div>
      </fieldset>
    </form>
  </>;
}
