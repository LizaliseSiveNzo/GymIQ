import {markFeature} from '../../lib/featureResearch.js';
import {useEffect, useMemo, useRef, useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import {requestAiConsent} from '../../lib/aiConsent.js';
import {checkedPlan, EVERY_DAY, resolveSchedule, weekday, weekOf} from '../../lib/mealSchedule.js';
import {canPlan} from '../../lib/foodSearch.js';
import catalogue from '../../../../supabase/functions/_shared/nutrition/foods.json';
import {buildPlan, buildPresetPlan, shufflePlan, WEEKLY_PLANS, eligibleRecipes, mealTotals} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import {foodScene, sceneStyle} from '../../lib/scenes.js';
import NutritionPlan from './NutritionPlan.jsx';
import MealEditor from './MealEditor.jsx';
import CanopyLight from '../../shell/CanopyLight.jsx';

const foods=catalogue.filter(canPlan);
const table = 'meal_schedule_versions';
const friendly = (day,options) => new Date(day+'T12:00:00').toLocaleDateString('en-ZA',options);
const pretty = day => friendly(day,{weekday:'long',day:'numeric',month:'short'});
const latest = (userId,day,scope) => supabase.from(table).select('starts_on,weekday,plan,target,created_at')
  .eq('user_id',userId).eq('weekday',scope).lte('starts_on',day)
  .order('starts_on',{ascending:false}).order('created_at',{ascending:false}).limit(1).maybeSingle();

export default function MealCalendar({premium=false,userId,goal,day,today,dated,onDate,onReview,onBuilder,onGoals,invoke,saved,busy}) {
  const [loaded,setLoaded]=useState(null);
  const [draft,setDraft]=useState(null);
  const [edit,setEdit]=useState(null);
  const [scope,setScope]=useState(EVERY_DAY);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  const [reload,setReload]=useState(0);
  const lock=useRef(false);
  const settings=goal?.settings||{};
  const target=goal?.result?.target;
  const name=friendly(day,{weekday:'long'});
  const locked=pending||busy;
  const canEdit=day>=today;
  const active=loaded && resolveSchedule(day,loaded.rows,loaded.dated);
  const current=active?.current;
  const savedPlan=useMemo(()=>{
    if(!current)return null;
    try{return {...current,plan:checkedPlan(current.plan,foods,goal?.settings||{})}}
    catch{return null}
  },[current,goal]);
  const display=draft||savedPlan;
  const baseExists=Boolean(active?.base?.plan);
  const daily=scope===EVERY_DAY;
  const dirty=!!(draft||edit);

  useEffect(()=>{
    let live=true;
    async function read(){
      const rows=await Promise.all([
        latest(userId,day,EVERY_DAY),latest(userId,day,weekday(day)),
        dated?.day===day?{data:dated}:supabase.from('nutrition_meal_plans').select('*').eq('user_id',userId).eq('day',day).maybeSingle()
      ]);
      if(rows.some(r=>r.error))throw Error();
      if(live)setLoaded({rows:rows.slice(0,2).map(r=>r.data).filter(Boolean),dated:rows[2].data});
    }
    read().catch(()=>{if(live)setError('Could not load this schedule. Reconnect and try again.');});
    return()=>{live=false};
  },[userId,day,dated,reload]);

  useEffect(()=>{window.scrollTo({top:0});},[day,!!edit,!!draft]);
  async function run(fn){
    if(lock.current||busy)return;
    lock.current=true;setPending(true);setError('');setMessage('');
    try{await fn()}catch(e){setError(e.message||'Try that again.')}
    finally{lock.current=false;setPending(false)}
  }
  function preview(plan,source='custom',guide=target){
    const checked=checkedPlan(plan,foods,settings);
    if(!draft)setScope(baseExists?weekday(day):EVERY_DAY);
    setDraft({plan:checked,target:guide||Math.round(checked.reduce((s,m)=>s+m.kcal,0)),source});
  }
  function generate(ai){
    return run(async()=>{
      if(ai&&(!premium||!await requestAiConsent('plan')))return;
      const result=ai?await invoke({action:'draft',consent:true,privacy_consent:'meal-plan-v1'}):
        {plan:buildPlan(target,foods,settings.diet,settings.excludes),source:'rules'};
      preview(result.plan,result.source,result.target??target);
      if(ai&&result.source!=='deepseek')setMessage('AI unavailable. Review this basic plan instead.');
    });
  }
  function preset(id){
    run(()=>preview(buildPresetPlan(WEEKLY_PLANS.find(p=>p.id===id),foods),'preset'));
  }
  function shuffle(slot){
    run(()=>preview(shufflePlan(display.plan,target,foods,settings.diet,settings.excludes,slot)));
  }
  function applyMeal(){
    run(()=>{
      const next=display.plan.map(m=>m.slot===edit.slot?{...edit,recipe_id:'coach-custom',preparation:undefined}:m);
      preview(next,'custom',display.target);setEdit(null);
    });
  }
  async function save(reset=false){
    return run(async()=>{
      const plan=reset?null:checkedPlan(display.plan,foods,settings);
      const key=reset?weekday(day):scope;
      const revision={user_id:userId,starts_on:day,weekday:key,plan,target:reset?null:display.target};
      const {data,error}=await supabase.from(table).insert(revision).select().single();
      if(error||!data)throw Error('Could not save your schedule. Check your connection and try again.');
      markFeature('meal_plan');
      setLoaded(prev=>({...prev,rows:[...prev.rows,data]}));
      setDraft(null);
      setMessage(reset?'Using the daily plan again.':key===EVERY_DAY?'Daily plan saved. Custom weekdays stay the same.':name+'s updated from '+pretty(day)+'.');
    });
  }
  function change(date){
    if(date&&date!==day&&!locked&&(!dirty||window.confirm('Discard unsaved meal changes?')))onDate(date);
  }
  let estimate='Check ingredients';
  if(edit)try{estimate=Math.round(mealTotals(edit.items,foods).kcal)+' kcal'}catch{/* incomplete ingredient */}
  const reviewAllowed=day<=today;
  const total=display?.plan?.reduce((sum,m)=>sum+Number(m?.kcal||0),0);
  return <section className="meal-calendar">
    <div className="calendar-title"><h1>Meal plan</h1>
      <input aria-label="Plan date" type="date" value={day} disabled={locked} onChange={e=>change(e.target.value)}/>
    </div>
    <div className="fuel-week">{weekOf(day).map(date=><button key={date} type="button" aria-pressed={day===date}
      disabled={locked} onClick={()=>change(date)}>{friendly(date,{weekday:'short'})}<b>{Number(date.slice(-2))}</b></button>)}</div>
    {error&&<p className="inline-error" role="alert">{error}</p>}
    {message&&<p className="nutrition-notice" role="status">{message}</p>}
    {!loaded ? error?<button className="btn btn-secondary" onClick={()=>{setError('');setReload(x=>x+1)}}>Try again</button>:<p role="status">Loading plan…</p>:
    edit?<MealEditor planning card={edit} foods={foods} meals={[...eligibleRecipes(foods,settings.diet,settings.excludes),...saved]}
      day={pretty(day)} estimate={estimate} busy={locked} onPatch={patch=>setEdit(m=>({...m,...patch}))} onSave={applyMeal} onCancel={()=>{setEdit(null);setError('')}}/>:
    <>
      {current&&!display&&<p role="status">Check your saved meals and dietary preferences. This plan needs rebuilding.</p>}
      {!display&&canEdit&&<div className="meal-landscape" style={sceneStyle(foodScene('home',day))}><CanopyLight/><h2>Plan your meals</h2><p>Start with one day. Personalise any weekday later.</p>
        {!goal&&<button className="btn btn-primary" onClick={onGoals}>Set a calorie guide</button>}
      </div>}
      {display&&<div className="meal-summary"><strong>{draft?'Review your plan':current===loaded.dated?'For this date':active.custom?'Every '+name:'Every day'}</strong>
        <span>{Math.round(total).toLocaleString()} kcal</span></div>}
      {draft&&<div className="meal-repeat">
        {baseExists?<label>Repeat from {pretty(day)}<select value={scope} onChange={e=>setScope(Number(e.target.value))} disabled={locked}>
          <option value={weekday(day)}>Every {name}</option><option value={EVERY_DAY}>Every day except custom days</option>
        </select></label>:<p>Repeats every day from {pretty(day)}. Change individual weekdays anytime.</p>}
        <button className="btn btn-primary" type="button" disabled={locked} onClick={()=>save()}>{pending?'Saving…':daily?'Save daily plan':'Save for '+name+'s'}</button>
        <button className="btn btn-ghost" disabled={locked} onClick={()=>{setDraft(null);setError('');setMessage('')}}>Discard</button>
      </div>}
      {!current&&!canEdit&&<p>No meals were planned for this date.</p>}
      <NutritionPlan premium={premium} goal={goal} plan={display} isToday={canEdit} busy={locked} calendar
        onGenerate={generate} onApply={preset} onShuffle={shuffle} onAdjust={m=>{setEdit(m);setError('');setMessage('')}}
        allowLog={reviewAllowed} onReview={m=>onReview(m,day)}/>
      {canEdit&&!draft&&current&&<div className="meal-links">
        {!baseExists&&savedPlan&&<button disabled={locked} className="btn btn-secondary" onClick={()=>run(()=>preview(savedPlan.plan,'custom',savedPlan.target))}>Repeat every day</button>}
        {baseExists&&active.custom&&<button className="btn btn-secondary" disabled={locked} onClick={()=>save(true)}>Use daily plan on {name}s</button>}
      </div>}
      {!draft&&<button className="btn btn-ghost" onClick={onBuilder} disabled={locked}>Open manual meal builder</button>}
    </>}
  </section>;
}
