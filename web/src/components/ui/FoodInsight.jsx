import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import {mealTotals} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import {FOOD_INSIGHTS} from '../../lib/foodInsight.js';
import {supabase} from '../../lib/supabaseClient.js';
import {sceneUrl} from '../../lib/scenes.js';
import FoodImage from './FoodImage.jsx';
import foodImages from '../../lib/foodImages.json';
import './foodInsight.css';
import './insightResults.css';
const foodById=Object.fromEntries(foods.map(f=>[f.id,f]));
export function foodInsightMatches(query){
 const q=query.trim().toLowerCase();
 return FOOD_INSIGHTS.flatMap(dish=>dish.versions.map(recipe=>({dish,recipe}))).filter(({dish,recipe})=>!q||[dish.name,...dish.aliases,recipe.name,...recipe.items.map(i=>foodById[i.food_id]?.name||'')].join(' ').toLowerCase().includes(q));
}
export function mealCard({recipe}) {
 const totals=mealTotals(recipe.items,foods);
 return {
   kind:'meal', id:recipe.id, title:recipe.name, recipe,
   label:recipe.slot[0].toUpperCase()+recipe.slot.slice(1),
   cover:sceneUrl(recipe.slot==='breakfast'?'breakfast':recipe.slot==='snack'?'prep':'bowl'), foodId:recipe.items.find(i=>foodImages[i.food_id])?.food_id,
   meta:Math.round(totals.kcal)+' kcal · '+Math.round(totals.protein)+' g protein'
 };
}
export function FoodInsightGuide({item,saveButton}){
 const {recipe}=item;
 const allergens=[...new Set(recipe.items.flatMap(i=>foodById[i.food_id]?.allergens||[]))];
 const [result,setResult]=useState(null),[status,setStatus]=useState('loading'),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let mounted=true;setStatus('loading');setResult(null);(async()=>{try{const {data,error}=await supabase.functions.invoke('food-insight-search',{body:{recipe_id:recipe.id}});if(error||!Array.isArray(data?.videos)||!Array.isArray(data?.sources))throw Error();if(mounted){setResult(data);setStatus(data.premium_required?'premium':'ready')}}catch{if(mounted)setStatus('error')}})();return()=>{mounted=false}},[recipe.id,attempt]);
 const videos=(result?.videos||[]).filter(v=>/^[A-Za-z0-9_-]{11}$/.test(v.id)&&typeof v.title==='string');
 const sources=(result?.sources||[]).filter(s=>{try{const u=new URL(s.url);return u.protocol==='https:'&&typeof s.title==='string'}catch{return false}});
 return <article className="food-idea">
 <strong>{item.meta}</strong>
 <div className="gi-ingredients">{recipe.items.map(i=><span key={i.food_id}>
   {foodImages[i.food_id] && <FoodImage foodId={i.food_id}/>}{i.grams} g {foodById[i.food_id]?.name||'Unknown ingredient'}
 </span>)}</div>
 <h3>Preparation</h3>
 <p>{recipe.preparation}</p>
 {allergens.length>0&&<p>Listed allergens: {allergens.join(', ')}. Check labels and preparation for other allergens and cross-contact.</p>}
 <div className="gi-actions">
   <Link to={`/bank?section=builder&insight=${encodeURIComponent(recipe.id)}`}>＋ Send to meal builder</Link>
   {saveButton}
 </div>
 <p className="food-idea-note">Estimates use the ingredients and portions above. Adjust them in the meal builder to match what you eat.</p>
 <section className="food-external"><span className="insight-eyebrow">MORE IDEAS</span><h3>Watch the recipe</h3>{status==='premium'&&<p>New recipe searches require <Link to="/more?upgrade=1#membership">GymIQ Premium</Link>.</p>}{status==='loading'&&<p role="status">Finding recipes and videos…</p>}{status==='error'&&<p role="status">Recipe search is temporarily unavailable. <button type="button" onClick={()=>setAttempt(n=>n+1)}>Try again</button></p>}{status==='ready'&&videos.length===0&&<p>No videos found for this meal yet.</p>}{videos.length>0&&<div className="insight-video-rail" tabIndex="0" aria-label="Recipe video examples">{videos.map(v=><a key={v.id} className="insight-video-card" href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer"><span className="insight-video-image"><img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/><span aria-hidden="true">▶</span></span><strong>{v.title}</strong><small>YouTube</small></a>)}</div>}{sources.length>0&&<><h3>Explore recipes</h3><div className="food-sources">{sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer"><strong>{s.title}</strong><small>{s.site}</small></a>)}</div></>}{result?.partial&&<p>Some results are temporarily unavailable.</p>}<p className="food-idea-note">External recipes and videos may use different ingredients and portions. Their nutrition can differ from this meal idea. Results are not reviewed by GymIQ.</p></section></article>;
}
