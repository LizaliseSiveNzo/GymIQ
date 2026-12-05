import {useState} from 'react';
import './quickLogging.css';

export function foodAsMeal(entry){return {name:entry.label||entry.name||'Food',slot:entry.meal_slot||entry.slot||'snack',items:entry.meal_snapshot?.items||entry.items||null,kcal:Math.abs(Number(entry.kcal)||0),...(entry.meal_snapshot?.product_macros||entry.product_macros?{product_macros:entry.meal_snapshot?.product_macros||entry.product_macros}:{})};}
export function mealPayload(meal,day){return {day,slot:meal.slot,name:meal.name.trim(),items:meal.items||null,kcal:meal.items?null:Number(meal.kcal),...(!meal.items&&meal.product_macros?{product_macros:meal.product_macros}:{})};}

export default function QuickMeals({recent=[],favourites=[],saved=[],day,busy,onUse,onLog,onRemove}){
 const [tab,setTab]=useState('recent');
 const distinct=[];const seen=new Set();
 for(const entry of recent){const meal=foodAsMeal(entry),key=JSON.stringify([meal.name,meal.slot,meal.items,meal.items?null:meal.kcal,meal.product_macros||null]);if(!seen.has(key)){distinct.push({...meal,id:entry.id});seen.add(key);}}
 const library=[],savedSeen=new Set();
 for(const {entry,source} of [...favourites.map(entry=>({entry,source:'favourite'})),...saved.map(entry=>({entry,source:'template'}))]){
  const meal=foodAsMeal(entry),key=JSON.stringify([meal.name,meal.slot,meal.items,meal.items?null:meal.kcal]);
  if(!savedSeen.has(key)){library.push({entry,source});savedSeen.add(key);}
 }
 const list=tab==='recent'?distinct.slice(0,8).map(entry=>({entry,source:'recent'})):library;
 return <div className="diary-quick-meals">
  <div className="diary-quick-heading"><h3>Quick meals</h3><span>For {day}</span></div>
  <div className="diary-quick-tabs" role="group" aria-label="Quick meals">
   <button type="button" className={tab==='recent'?'is-active':''} aria-pressed={tab==='recent'} onClick={()=>setTab('recent')}>Recent</button>
   <button type="button" className={tab==='saved'?'is-active':''} aria-pressed={tab==='saved'} onClick={()=>setTab('saved')}>Saved</button>
  </div>
  <div className="diary-quick-list">{list.map(({entry,source})=>{const meal=source==='recent'?entry:foodAsMeal(entry);return <article className="diary-quick-row" key={`${source}-${entry.id}`}>
   <div><strong>{meal.name}</strong><small>{meal.slot} {meal.items?'· saved portions':`· ${Math.round(meal.kcal)} kcal`}{source==='favourite'?' · favourite':source==='template'?' · saved meal':''}</small></div>
   <div className="diary-quick-actions"><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>onLog(meal)}>Log again</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={()=>onUse(meal)}>Adjust</button>{source==='favourite'&&<button type="button" className="btn btn-ghost" disabled={busy} aria-label={`Remove ${meal.name} from favourites`} onClick={()=>onRemove(entry)}>Remove</button>}</div>
  </article>;})}</div>
  {!list.length&&<p className="subtle diary-quick-empty">{tab==='recent'?'Recently logged food will appear here.':'Save a favourite or meal template to find it here.'}</p>}
 </div>;
}
