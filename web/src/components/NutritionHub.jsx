import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import {readView,saveView} from '../lib/deviceCache.js';
import foods from '../../../supabase/functions/_shared/nutrition/foods.json';
import { RECIPES, SLOTS, WEEKLY_PLANS, calorieGuide, mealTotals, localDay, periodSummary, eligibleRecipes, planMatchesDiet } from '../../../supabase/functions/_shared/nutrition/planner.js';
import './nutrition.css';
import {useLogSync} from '../context/LogSyncContext.jsx';
import {dailyNutrients} from '../lib/dailyNutrients.js';
import {subscribeSynced,prepareFoodRemoval} from '../lib/logQueue.js';
import QuickMeals,{mealPayload} from './ui/QuickMeals.jsx';
import AddFoodSheet from './ui/AddFoodSheet.jsx';
import {isLiveCoachOpen} from '../lib/liveCoachPresence.js';
import FoodImage from './ui/FoodImage.jsx';
import NutritionOverview from './ui/NutritionOverview.jsx';
import MealEditor from './ui/MealEditor.jsx';
import CorrectionForm,{parseCorrectedProductMacros} from './ui/CorrectionForm.jsx';
import MealScanSheet from './ui/MealScanSheet.jsx';
import ProductScanSheet from './ui/ProductScanSheet.jsx';
import PlannedMealReview from './ui/PlannedMealReview.jsx';
import DiaryNutrientsDialog from './ui/DiaryNutrientsDialog.jsx';
import {diaryNutrients} from '../lib/diaryNutrients.js';
import {analyzeMealPhoto} from '../lib/mealVision.js';
import {hasAiConsent,requestAiConsent} from '../lib/aiConsent.js';
import {queueMealCard} from '../lib/mealCardLog.js';
import {useCoachPageContext} from '../shell/coachContext.js';
import {foodInsightRecipe} from '../lib/foodInsight.js';
const AiReviewCard=lazy(()=>import('./ui/AiReviewCard.jsx'));
const QuickCommand=lazy(()=>import('./ui/QuickCommand.jsx'));

const initial={sex:'female',age:'',height_cm:'',weight_kg:'',goal_weight_kg:'',monthly_loss_kg:1,activity_level:'sedentary',gym_days:3,gym_minutes:45,gym_basis:'planned',diet:'regular',excludes:[],general_plan:false};
const buildFoods=foods.filter(f=>f.category!=='junk');
const blankMeal=()=>({id:crypto.randomUUID(),name:'',slot:'breakfast',items:[{food_id:buildFoods[0].id,grams:50}],manual:false,kcal:''});
const format=n=>Math.round(Number(n)||0).toLocaleString();
const startOfWeek=day=>{const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()-(d.getDay()+6)%7);return localDay(d);};
const addDays=(day,n)=>{const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()+n);return localDay(d);};
const dateLabel=day=>new Date(`${day}T12:00:00`).toLocaleDateString(undefined,{day:'numeric',month:'short'});
async function invoke(body){
  const {data,error}=await supabase.functions.invoke('gymiq-meal-plan',{body:{...body,offset:new Date().getTimezoneOffset()}});
  if(error){let message;try{message=(await error.context.json()).error;}catch{/* generic network error */}throw Error(message||'Could not reach the planner. Please try again.');}
  if(data?.error)throw Error(data.error);
  return data;
}
export default function NutritionHub({userId,section='home',onSectionChange=()=>{},insightRecipeId=null,onInsightConsumed=()=>{}}){
  const sync=useLogSync();
  const setCoachPageContext=useCoachPageContext();
  const [recent,setRecent]=useState([]),[favourites,setFavourites]=useState([]);
  const [day,setDay]=useState(localDay()),[settings,setSettings]=useState(initial),[goal,setGoal]=useState(null);
  const [days,setDays]=useState([]),[entries,setEntries]=useState([]),[saved,setSaved]=useState([]),[plan,setPlan]=useState(null);
  const [cards,setCards]=useState(()=>SLOTS.map(slot=>({...blankMeal(),slot}))),[editingId,setEditingId]=useState(null),[correcting,setCorrecting]=useState(null),[period,setPeriod]=useState('day');
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [weights,setWeights]=useState([]),[weighIn,setWeighIn]=useState('');
  const [planReview,setPlanReview]=useState(null);
  const [nutrientEntry,setNutrientEntry]=useState(null);
  const [addFoodOpen,setAddFoodOpen]=useState(false),[quickVoiceOpen,setQuickVoiceOpen]=useState(false),[addFeedback,setAddFeedback]=useState(null);
  const [photoBusy,setPhotoBusy]=useState(false),[photoResult,setPhotoResult]=useState(null),[photoError,setPhotoError]=useState(''),[photoPreview,setPhotoPreview]=useState(null),[photoItems,setPhotoItems]=useState(null),[photoProduct,setPhotoProduct]=useState(null);
  const photoInput=useRef(null),galleryInput=useRef(null),foodWriteLock=useRef(false),editorNewCardId=useRef(null),openedInsight=useRef(null);
  const today=localDay();
  const goalDialog=useRef(null);
  const [goalDismissed,setGoalDismissed]=useState(false);
  useEffect(()=>{setCoachPageContext({kind:'nutrition',day});return()=>setCoachPageContext(null);},[day,setCoachPageContext]);
  useEffect(()=>{let active=true;setLoading(true);setError('');
    const saved=readView(userId,`nutrition:${day}`);
    function show(values){
      const [g,d,e,m,p,legacy,recent,favourites,w,profile]=values;
      setRecent(recent||[]);setFavourites(favourites||[]);
      setGoal(g);setDays(d||[]);setEntries(e||[]);setSaved(m||[]);setPlan(p);
      setWeights(w||[]);
      if(g)setSettings({...initial,...g.settings});
      else if(legacy)setSettings({...initial,sex:legacy.sex||initial.sex,age:legacy.age||'',height_cm:legacy.height_cm||'',weight_kg:legacy.weight_kg||'',goal_weight_kg:legacy.goal_weight_kg||''});
      else if(profile)setSettings({...initial,sex:profile.sex||initial.sex,age:profile.dob?String(Math.max(18,Math.floor((Date.now()-new Date(profile.dob+'T12:00:00').getTime())/(365.2425*86400000)))):'',height_cm:profile.height_cm||initial.height_cm});
      setLoading(false);
    }
    if(saved)show(saved.data);
    async function load(){
      if(!navigator.onLine){if(!saved){setLoading(false);setError('No saved food records for this day. The meal builder still works; connect to load your diary.');}return;}
      const results=await Promise.all([
        supabase.from('nutrition_goals').select('*').eq('user_id',userId).maybeSingle(),
        supabase.rpc('nutrition_period',{p_day:day,p_offset:new Date().getTimezoneOffset()}),
        supabase.rpc('nutrition_food_entries',{p_day:day,p_offset:new Date().getTimezoneOffset()}),
        supabase.from('saved_meals').select('*').eq('user_id',userId).order('created_at',{ascending:false}),
        supabase.from('nutrition_meal_plans').select('*').eq('user_id',userId).eq('day',day).maybeSingle(),
        supabase.from('calorie_bank').select('*').eq('user_id',userId).maybeSingle(),
        supabase.from('calorie_transactions').select('id,label,kcal,meal_slot,meal_snapshot,log_day').eq('user_id',userId).eq('kind','food').order('occurred_at',{ascending:false}).limit(30),
        supabase.from('food_favourites').select('*').eq('user_id',userId).order('created_at',{ascending:false}),
        supabase.from('body_metrics').select('metric_date,weight_kg').eq('client_id',userId).not('weight_kg','is',null).order('metric_date',{ascending:false}).limit(12),
        supabase.from('users').select('sex,dob,height_cm').eq('id',userId).maybeSingle(),
      ]);
      if(!active)return;
      if(results.some(r=>r.error)){if(!saved)setError('Your nutrition records could not load. Reconnect to retry.');setLoading(false);return;}
      const values=results.map(r=>r.data);saveView(userId,`nutrition:${day}`,values);show(values);
    }
    void load().catch(()=>{if(active){if(!saved)setError('Your nutrition records could not load. Please reconnect.');setLoading(false);}});
    window.addEventListener('online',load);
    return()=>{active=false;window.removeEventListener('online',load);};
  },[userId,day]);
  // Keep corrections and newly generated plans in the next offline snapshot.
  useEffect(()=>{
    if(loading)return;
    const previous=readView(userId,`nutrition:${day}`)?.data;
    if(!previous)return;
    saveView(userId,`nutrition:${day}`,[goal,days,entries,saved,plan,previous[5],recent,favourites,weights]);
  },[loading,userId,day,goal,days,entries,saved,plan,recent,favourites,weights]);
  async function refresh(){
    const [d,e]=await Promise.all([supabase.rpc('nutrition_period',{p_day:day,p_offset:new Date().getTimezoneOffset()}),supabase.rpc('nutrition_food_entries',{p_day:day,p_offset:new Date().getTimezoneOffset()})]);
    if(d.error||e.error)throw Error('Saved, but totals could not refresh. Reload to see the latest records.');
    setDays(d.data||[]);setEntries(e.data||[]);
  }
  useEffect(()=>subscribeSynced(entry=>{if(entry.userId===userId&&entry.kind==='food'){void refresh().catch(()=>setError('Food synced, but totals could not refresh. Reload when connected.'));supabase.from('calorie_transactions').select('id,label,kcal,meal_slot,meal_snapshot,log_day').eq('user_id',userId).eq('kind','food').order('occurred_at',{ascending:false}).limit(30).then(({data,error})=>{if(!error)setRecent(data||[]);});}}),[userId,day]);
  useEffect(()=>{let active=true;async function refreshAfterCoach(){
    if(!navigator.onLine)return;
    try{
      await refresh();
      const [nextPlan,nextMeals,nextRecent]=await Promise.all([
        supabase.from('nutrition_meal_plans').select('*').eq('user_id',userId).eq('day',day).maybeSingle(),
        supabase.from('saved_meals').select('*').eq('user_id',userId).order('created_at',{ascending:false}),
        supabase.from('calorie_transactions').select('id,label,kcal,meal_slot,meal_snapshot,log_day').eq('user_id',userId).eq('kind','food').order('occurred_at',{ascending:false}).limit(30),
      ]);
      if(nextPlan.error||nextMeals.error||nextRecent.error)throw Error('Could not refresh your meals.');
      if(active){setPlan(nextPlan.data);setSaved(nextMeals.data||[]);setRecent(nextRecent.data||[]);}
    }catch{if(active)setError('Could not refresh your food records. Reload when connected.');}
  }
  window.addEventListener('gymiq-coach-updated',refreshAfterCoach);
  return()=>{active=false;window.removeEventListener('gymiq-coach-updated',refreshAfterCoach);};
  },[userId,day]);
  async function action(fn){if(busy)return;setBusy(true);setError('');setNotice('');try{await fn();}catch(e){setError(e.message||'Could not save. Please try again.');}finally{setBusy(false);}}
  async function saveGoal(e){e.preventDefault();await action(async()=>{
    const data=await invoke({action:'goal',settings});
    setGoal({settings:data.settings,result:data.result});onSectionChange('home');
    await refresh();setNotice('Goal saved from today. Earlier calorie guides stay unchanged. Rebuild today’s plan to use the new guide.');
  });}
  async function generate(withAi){await action(async()=>{
    if(withAi&&!await requestAiConsent('plan'))return;
    const data=await invoke({action:'plan',consent:withAi,...(withAi?{privacy_consent:'meal-plan-v1'}:{})});
    setPlan({...data,day:today});
    setNotice(data.source==='deepseek'?'AI meal choices ready. GymIQ applied your preferences and calculated portions.':withAi?'AI is unavailable or its allowance is used up. A basic plan is ready.':'Your basic meal plan is ready.');
  });}
  async function shuffle(slot='all'){await action(async()=>{
    const data=await invoke({action:'shuffle',slot});
    setPlan({...data,day:today});
    setNotice(slot==='all'?'All four meals shuffled. Your logged food is unchanged.':`${slot[0].toUpperCase()+slot.slice(1)} changed. The other meals and your food diary are unchanged.`);
  });}
  async function applyPreset(presetId){await action(async()=>{
    const data=await invoke({action:'preset',preset_id:presetId});
    setPlan({...data,day:today});
    setNotice('Preset applied to today. Tick meals in the builder when eaten.');
  });}
  async function setDefaultPlan(presetId){await action(async()=>{
    const data=await invoke({action:'default',preset_id:presetId});
    setGoal(g=>g?{...g,settings:data.settings}:g);
    setNotice('Daily default saved. New days will offer this plan.');
  });}
  function newCard(slot){return {...blankMeal(),slot};}
  const cardById=id=>cards.find(c=>c.id===id);
  const patchCard=(id,patch)=>setCards(cs=>cs.map(c=>c.id===id?{...c,...patch}:c));
  function cardKcal(card){if(card.manual)return card.kcal?`${format(card.kcal)} kcal`:'— kcal';try{const t=mealTotals(card.items,foods);return `${format(t.kcal)} kcal · P ${format(t.protein)}g · C ${format(t.carbs)}g · F ${format(t.fat)}g`;}catch{return '—';}}
  function openPlanReview(meal){setError('');setPlanReview({day,meal:{...meal,items:meal.items.map(item=>({...item}))}});}
  async function confirmPlanMeal(meal,selectedDay,requestId){
    if(foodWriteLock.current||busy)throw Error('Wait for the current save to finish.');
    foodWriteLock.current=true;setBusy(true);setError('');setNotice('');
    try{
      if(!meal.name?.trim())throw Error('Give the meal a name first.');
      mealTotals(meal.items,foods);
      await sync.enqueue('food',mealPayload(meal,selectedDay),requestId);
      setPlanReview(null);onSectionChange('diary');
      setNotice(`${meal.name} saved for ${selectedDay} · ${meal.slot}. It will appear in your diary after sync.`);
    }finally{foodWriteLock.current=false;setBusy(false);}
  }
  function useQuick(value){
    if(editingId||correcting){setNotice('Finish or cancel your current edit before starting another.');onSectionChange('builder');return;}
    const card={...newCard(value.slot||'snack'),name:value.name,items:value.items?value.items.map(i=>({...i})):null,manual:!value.items,kcal:value.items?'':String(value.kcal),product_macros:value.product_macros?{...value.product_macros}:null,eaten:false};
    setCards(cs=>[...cs,card]);editorNewCardId.current=card.id;setCorrecting(null);setEditingId(card.id);onSectionChange('builder');
  }
  useEffect(()=>{
    if(!insightRecipeId){openedInsight.current=null;return;}
    if(loading||editingId||correcting||openedInsight.current===insightRecipeId)return;
    openedInsight.current=insightRecipeId;
    const recipe=foodInsightRecipe(insightRecipeId);
    if(recipe){try{mealTotals(recipe.items,foods);useQuick(recipe);}catch{setError('This meal could not be opened. Please try again.');}}
    else setError('That meal idea is unavailable.');
    onInsightConsumed();
  },[insightRecipeId,loading,editingId,correcting]);
  function openAddFood(){
    if(editingId||correcting){setNotice('Finish or cancel your current edit before starting another.');onSectionChange('builder');return;}
    const card={...newCard('snack'),items:[{food_id:'',grams:''}]};
    setCards(cs=>[...cs,card]);editorNewCardId.current=card.id;
    setCorrecting(null);setEditingId(card.id);onSectionChange('builder');
  }
  async function selectFoodPhoto(input){
    if(!await requestAiConsent('photo'))return;
    setAddFeedback(null);setError('');input.current?.click();setAddFoodOpen(false);
  }
  function cancelCardEdit(){if(editorNewCardId.current===editingId)setCards(cs=>cs.filter(c=>c.id!==editingId));editorNewCardId.current=null;setEditingId(null);}
  async function logQuick(value){if(foodWriteLock.current||busy)return;foodWriteLock.current=true;setBusy(true);setAddFeedback(null);try{await enqueueFood(value,crypto.randomUUID());setAddFeedback({text:`${value.name} saved for ${day} · ${value.slot}. It will appear after sync.`});}catch(e){setAddFeedback({error:true,text:e.message||'Could not save. Please try again.'});}finally{setBusy(false);foodWriteLock.current=false;}}
  async function removeFavourite(entry){if(busy)return;setBusy(true);setAddFeedback(null);try{const {error}=await supabase.from('food_favourites').delete().eq('user_id',userId).eq('id',entry.id);if(error)throw Error('Could not remove favourite.');setFavourites(v=>v.filter(f=>f.id!==entry.id));setAddFeedback({text:'Removed from favourites.'});}catch(e){setAddFeedback({error:true,text:e.message||'Could not remove favourite.'});}finally{setBusy(false);}}

  function edit(entry){if(editingId||correcting){setNotice('Finish or cancel your current edit before starting another.');onSectionChange('builder');return;}setCorrecting({id:entry.id,name:entry.label||'Food',slot:entry.meal_slot||'snack',items:entry.meal_snapshot?.items?.map(item=>({...item}))||null,manual:!entry.meal_snapshot?.items,kcal:Math.abs(entry.kcal),product_macros:entry.meal_snapshot?.product_macros?{...entry.meal_snapshot.product_macros}:null});onSectionChange('builder');}
  function addCard(){setCards(cs=>[...cs,newCard('snack')]);}
  function removeCard(id){setCards(cs=>cs.filter(c=>c.id!==id));}
  async function enqueueFood(value,id){
    if(!value.name.trim())throw Error('Give the food a name first.');
    if(value.items)mealTotals(value.items,foods);
    else if(!Number.isInteger(Number(value.kcal))||Number(value.kcal)<1||Number(value.kcal)>10000)throw Error('Enter 1–10,000 whole calories.');
    await sync.enqueue('food',mealPayload(value,day),id);
  }
  async function onPhotoFile(e){
    const files=Array.from(e.target.files||[]).slice(0,3);e.target.value='';
    if(!files.length)return;
    if(!hasAiConsent('photo')){setError('Allow photo analysis before sending an image.');return;}
    setPhotoBusy(true);setPhotoError('');setPhotoResult(null);setPhotoProduct(null);setPhotoPreview(URL.createObjectURL(files[0]));
    try{
      const result=await analyzeMealPhoto(files);setPhotoResult(result);
      if(result.kind==='product')setPhotoProduct(result.product);
      else setPhotoItems(result.foods||[]);
    }
    catch(err){setPhotoError(err.message||'Could not analyse that photo.');}
    finally{setPhotoBusy(false);}
  }
  async function logPhotoProduct(value){
    await sync.enqueue('food',mealPayload({name:value.name,slot:value.slot,items:null,kcal:value.kcal,product_macros:value.product_macros},value.day),value.requestId);
    setPhotoProduct(null);setPhotoResult(null);setPhotoPreview(null);
    setNotice(`Product saved for ${value.slot} · ${value.day}. It enters your diary after sync.`);
  }
  function patchPhotoItem(i,patch){setPhotoItems(prev=>prev.map((f,n)=>n===i?{...f,...patch}:f));}
  function addPhotoItem(foodId){const food=foods.find(f=>f.id===foodId);if(food)setPhotoItems(prev=>[...(prev||[]),{name:food.name,food_id:food.id,grams:food.portion_grams||100,estimated:false}]);}
  function removePhotoItem(i){setPhotoItems(prev=>(prev||[]).filter((_,n)=>n!==i));}
  async function savePhotoMeal(selectedDay,slot){
    if((photoItems||[]).some(f=>!f.food_id||!(f.grams>0))){setPhotoError('Choose a matching food and portion for each item before logging.');return;}
    const items=(photoItems||[]).filter(f=>f.food_id&&f.grams>0).map(f=>({food_id:f.food_id,grams:f.grams}));
    if(!items.length){setPhotoError('No recognisable foods matched the library. Pick a food or log it manually instead.');return;}
    const name=(photoItems||[]).filter(f=>f.food_id).map(f=>f.name).slice(0,3).join(' + ');
    await action(async()=>{
      await sync.enqueue('food',mealPayload({name,slot,items,kcal:null},selectedDay),crypto.randomUUID());
      setPhotoResult(null);setPhotoPreview(null);setPhotoItems(null);
      setNotice(`Saved to ${slot} · ${selectedDay}.`);
    });
  }
  async function toggleEaten(card){
    if(busy||foodWriteLock.current)return;
    foodWriteLock.current=true;
    try{await action(async()=>{
      if(card.eaten){
        const logId=card.logId||card.id;
        await prepareFoodRemoval(logId,userId);
        const {error}=await supabase.from('calorie_transactions').delete().eq('id',logId).eq('user_id',userId).eq('kind','food');
        if(error)throw Error('Could not remove that entry.');
        patchCard(card.id,{eaten:false,logId:null});
        await refresh();
      }else{
        if(!card.name.trim())throw Error('Name this meal before ticking it.');
        if(card.items)mealTotals(card.items,foods);
        else if(!Number.isInteger(Number(card.kcal))||Number(card.kcal)<1||Number(card.kcal)>10000)throw Error('Enter valid calories.');
        const logId=await queueMealCard({name:card.name,slot:card.slot,items:card.manual?null:card.items,kcal:Number(card.kcal),product_macros:card.manual?parseCorrectedProductMacros(card.product_macros):null},enqueueFood);
        patchCard(card.id,{eaten:true,logId});
        setNotice('Meal ticked. It enters your diary and totals after sync.');
      }
    });}finally{foodWriteLock.current=false;}
  }
  async function logFromEditor(){
    const card=cardById(editingId);if(!card||card.eaten)return;
    if(foodWriteLock.current)return;foodWriteLock.current=true;
    try{await action(async()=>{
        const logId=await queueMealCard({name:card.name,slot:card.slot,items:card.manual?null:card.items,kcal:Number(card.kcal),product_macros:card.manual?parseCorrectedProductMacros(card.product_macros):null},enqueueFood);
        patchCard(card.id,{eaten:true,logId});editorNewCardId.current=null;setEditingId(null);onSectionChange('diary');
        setNotice('Food saved on this device. It enters your diary and totals after sync.');
      });}finally{foodWriteLock.current=false;}
  }
  function saveCard(){const card=cardById(editingId);if(!card)return;if(!card.name.trim()){setError('Give the meal a name first.');return;}if(card.items)try{mealTotals(card.items,foods);}catch(e){setError(e.message);return;}else if(!Number.isInteger(Number(card.kcal))||Number(card.kcal)<1||Number(card.kcal)>10000){setError('Enter valid calories.');return;}editorNewCardId.current=null;setEditingId(null);setNotice('Meal saved. Tick it when eaten.');}
  async function saveCorrection(e){e.preventDefault();await action(async()=>{
    if(!sync.online)throw Error('Connect before correcting a saved entry.');
    const productMacros=correcting.manual?parseCorrectedProductMacros(correcting.product_macros):null;
    const {error}=productMacros
      ?await supabase.rpc('log_nutrition_product',{p_id:correcting.id,p_day:day,p_slot:correcting.slot,p_name:correcting.name,p_kcal:Number(correcting.kcal),p_macros:productMacros})
      :await supabase.rpc('log_nutrition_food',{p_id:correcting.id,p_day:day,p_slot:correcting.slot,p_name:correcting.name,p_items:correcting.manual?null:correcting.items,p_kcal:correcting.manual?Number(correcting.kcal):null});
    if(error)throw Error(error.message);
    setCorrecting(null);await refresh();
    const {data:updatedRecent,error:recentError}=await supabase.from('calorie_transactions').select('id,label,kcal,meal_slot,meal_snapshot,log_day').eq('user_id',userId).eq('kind','food').order('occurred_at',{ascending:false}).limit(30);
    if(!recentError)setRecent(updatedRecent||[]);
    setNotice(recentError?'Food entry corrected. Reopen the page to refresh recent meals.':'Food entry corrected. Totals updated.');
  });}
  async function saveFavourite(){const card=cardById(editingId);if(!card)return;await action(async()=>{
    if(card.product_macros)throw Error('Product nutrients are kept in Recent meals; favourites do not yet support them.');
    const value={name:card.name.trim(),slot:card.slot,items:card.manual?null:card.items,kcal:card.manual?Number(card.kcal):null};
    if(!value.name)throw Error('Give your favourite a name first.');
    if(value.items)mealTotals(value.items,foods);else if(!Number.isInteger(value.kcal)||value.kcal<1||value.kcal>10000)throw Error('Enter valid label calories.');
    const {data,error}=await supabase.from('food_favourites').upsert({user_id:userId,...value},{onConflict:'user_id,fingerprint'}).select().single();
    if(error)throw Error('Could not save your favourite.');setFavourites(v=>[data,...v.filter(f=>f.id!==data.id)]);setNotice('Favourite saved.');
  });}
  async function saveMeal(){const card=cardById(editingId);if(!card)return;await action(async()=>{
    mealTotals(card.items,foods);
    if(!card.name.trim())throw Error('Give your meal a name first.');
    const {data,error}=await supabase.from('saved_meals').insert({user_id:userId,name:card.name.trim(),slot:card.slot,items:card.items}).select().single();
    if(error)throw Error('Could not save this meal.');setSaved(v=>[data,...v]);setNotice('Meal saved to your library.');
  });}
  async function removeFood(entry){await action(async()=>{
    await prepareFoodRemoval(entry.id,userId);
    const {error}=await supabase.from('calorie_transactions').delete().eq('id',entry.id).eq('user_id',userId).eq('kind','food');
    if(error)throw Error('Could not remove that entry.');
    setCards(cs=>cs.map(c=>(c.logId||c.id)===entry.id?{...c,eaten:false,logId:null}:c));
    const cleared=await supabase.from('nutrition_day_status').delete().eq('user_id',userId).eq('day',day);
    if(cleared.error)throw Error('Entry removed, but day status could not refresh.');
    await refresh();setNotice('Food entry removed. Totals updated.');
  });}
  const update=(key,value)=>setSettings(s=>({...s,[key]:value}));
  let preview=null;
  try{if(settings.gym_basis==='planned')preview=calorieGuide(settings);}catch{/* show validation on save */}
  const preferences=goal?.settings||{diet:'regular',excludes:[]};
  const presets=eligibleRecipes(foods,preferences.diet,preferences.excludes);
  const planCompatible=!plan||planMatchesDiet(plan.plan,foods,preferences.diet,preferences.excludes);
  const dayData=days.find(d=>d.day===day);
  const periodStart=period==='day'?day:period==='week'?startOfWeek(day):day.slice(0,7)+'-01';
  const summary=periodSummary(days,periodStart,day);
  const dayMacros=dailyNutrients(entries,foods);
  const guideKcal=Number(dayData?.target)||0;
  const macroTargets={protein:guideKcal?Math.round(guideKcal*0.25/4):0,carbs:guideKcal?Math.round(guideKcal*0.45/4):0,fat:guideKcal?Math.round(guideKcal*0.30/9):0};
  const guideKnown=summary.guideDays===summary.days&&summary.guideDays>0;
  const weekStartDay=startOfWeek(day),currentWeekStart=startOfWeek(today);
  function shiftWeek(n){if(editingId||correcting||planReview){setNotice('Finish or cancel your current edit before changing the date.');return;}const d=addDays(startOfWeek(day),n);setDay(d);setCards(SLOTS.map(slot=>({...blankMeal(),slot})));setEditingId(null);setCorrecting(null);}
  const show=key=>section==='home'||section===key;
  useEffect(()=>{
    if(!loading && !goal && !goalDismissed && goalDialog.current){
      goalDialog.current.showModal();
    }
  },[loading,goal,goalDismissed]);
  const datePicker=<label className="nutrition-date"><span>Viewing day</span><input type="date" aria-label="Choose viewing day" disabled={busy||!!editingId||!!correcting||!!planReview} title={editingId||correcting||planReview?'Finish or cancel your current edit before changing the date.':undefined} value={day} max={today} min={localDay(new Date(Date.now()-365*86400000))} onClick={e=>{try{e.currentTarget.showPicker?.();}catch{/* Native date input remains available. */}}} onChange={e=>{if(e.target.value){setDay(e.target.value);setCards(SLOTS.map(slot=>({...blankMeal(),slot})));setEditingId(null);setCorrecting(null);}}}/></label>;
  if(loading)return <div className="mf-card" role="status">Loading your food & goals…</div>;
  return <div className={`nutrition-hub${section==='home'?' nutrition-hub--home':''}`}>
    {error&&<p className="inline-error mf-card" role="alert">{error}</p>}
    {notice&&<p className="nutrition-notice" role="status">{notice}</p>}
    {section!=='home'&&!['sources','insights'].includes(section)&&<div className="nutrition-view-date">{datePicker}</div>}
    {section==='home'&&<NutritionOverview day={day} today={today} datePicker={datePicker} weekStartDay={weekStartDay} currentWeekStart={currentWeekStart} weekEnd={addDays(weekStartDay,6)} dateLabel={dateLabel} shiftWeek={shiftWeek} busy={busy} period={period} setPeriod={setPeriod} summary={summary} guideKnown={guideKnown} dayMacros={dayMacros} macroTargets={macroTargets} onGoals={()=>onSectionChange('goals')}/>}
    {show('diary')&&<section className="mf-card nutrition-diary-section"><div className="nutrition-diary-heading"><h2>Food diary</h2><button type="button" className="btn btn-primary nutrition-add-food" disabled={busy} onClick={()=>{setAddFeedback(null);setAddFoodOpen(true);}}>+ Add food</button></div>{sync.pending.filter(e=>e.kind==='food'&&e.payload.day===day).map(e=><div className="nutrition-log pending-food" key={e.id}><button type="button" className="pending-food-details" onClick={()=>setNutrientEntry({label:e.payload.name,kcal:e.payload.kcal,meal_snapshot:{items:e.payload.items,product_macros:e.payload.product_macros}})} aria-label={`View nutrition for ${e.payload.name}`}><strong>{e.payload.name}</strong></button><span>Saved on device · {e.status==='conflict'?'review conflict':'not yet in totals'}</span></div>)}{entries.length===0?<p className="subtle">Nothing logged for this day.</p>:entries.map(e=><div className="diary-entry" key={e.id}><button type="button" className="diary-entry-details" onClick={()=>setNutrientEntry(e)} aria-label={`View nutrition for ${e.label||'Food'}`}><span className="diary-entry-media">{e.meal_snapshot?.items?.[0]?.food_id?<FoodImage foodId={e.meal_snapshot.items[0].food_id}/>:<span className="diary-entry-placeholder" aria-hidden="true">🍽</span>}</span><span className="diary-entry-body"><strong>{e.label||'Food'}</strong><span className="subtle">{e.meal_slot||'Food'}</span></span><span className="diary-entry-kcal"><strong>{format(Math.abs(e.kcal))}</strong><small>kcal</small></span></button><div className="diary-entry-actions"><button className="btn btn-ghost" disabled={busy} onClick={()=>edit(e)}>Edit</button><button className="btn btn-ghost" disabled={busy} onClick={()=>removeFood(e)}>Remove</button></div></div>)}
      <button type="button" className={`btn btn-block nutrition-save-day${dayData?.complete?' is-complete':''}`} disabled={busy||entries.length===0||sync.pending.some(e=>e.kind==='food'&&e.payload.day===day)} onClick={()=>{const complete=!dayData?.complete;const previous=dayData?.complete||false;setDays(v=>v.map(d=>d.day===day?{...d,complete}:d));action(async()=>{const {error}=await supabase.from('nutrition_day_status').upsert({user_id:userId,day,complete},{onConflict:'user_id,day'});if(error){setDays(v=>v.map(d=>d.day===day?{...d,complete:previous}:d));throw Error('Could not update day status.');}await refresh();});}}>{dayData?.complete?'Mark day incomplete':'Mark day complete'}</button>
    </section>}
    {section==='goals'&&<section className="mf-card"><h2>Your monthly goal</h2><p className="subtle">For general adult planning. Use 0 kg for maintenance. This tool does not provide a weight-gain plan. Limits may reduce the requested pace.</p><form onSubmit={saveGoal} className="nutrition-form">
      <div className="nutrition-fields"><label>Sex used for energy estimate<select value={settings.sex} onChange={e=>update('sex',e.target.value)}><option value="female">Female</option><option value="male">Male</option></select></label>
      {[['age','Age · years',18,85,1],['height_cm','Height · cm',130,230,.1],['weight_kg','Current weight · kg',35,300,.1],['goal_weight_kg','Goal weight · kg',35,300,.1],['monthly_loss_kg','Wanted loss · kg / 30 days',0,4,.1]].map(([key,label,min,max,step])=><label key={key}>{label}<input required type="number" inputMode="decimal" min={min} max={max} step={step} value={settings[key]} onChange={e=>update(key,e.target.value)}/></label>)}
      <label>Daily activity outside the gym<select value={settings.activity_level} onChange={e=>update('activity_level',e.target.value)}><option value="sedentary">Mostly sitting</option><option value="light">Some walking / standing</option><option value="moderate">Active work / much walking</option></select></label>
      <label>Gym activity estimate<select value={settings.gym_basis} onChange={e=>update('gym_basis',e.target.value)}><option value="planned">My planned weekly schedule</option><option value="recorded">Finished sessions · last 28 days</option></select></label>
      {settings.gym_basis==='planned'&&<><label>Gym days per week<input type="number" min="0" max="7" step="1" required value={settings.gym_days} onChange={e=>update('gym_days',e.target.value)}/></label><label>Minutes per session<input type="number" min="0" max="180" step="1" required value={settings.gym_minutes} onChange={e=>update('gym_minutes',e.target.value)}/></label></>}
      <label>Meal preference<select value={settings.diet} onChange={e=>update('diet',e.target.value)}><option value="regular">Mixed meals · meat, fish & eggs (default)</option><option value="vegetarian">Vegetarian</option><option value="vegan">Vegan</option></select></label></div>
      <fieldset className="nutrition-exclusions"><legend>Ingredients to exclude from generated plans</legend>{['milk','egg','fish','wheat','gluten','soy','nuts'].map(a=><label key={a}><input type="checkbox" checked={settings.excludes.includes(a)} onChange={e=>update('excludes',e.target.checked?[...settings.excludes,a]:settings.excludes.filter(x=>x!==a))}/>{a}</label>)}</fieldset>
      <p className="subtle">Exclusions filter listed ingredients. Check packaging and preparation for other allergens and cross-contact. These presets are not a clinical diet or an allergy guarantee.</p>
      <label className="nutrition-check"><input type="checkbox" required checked={settings.general_plan} onChange={e=>update('general_plan',e.target.checked)}/><span>I am an adult and this general planner is appropriate for me. I am not pregnant or breastfeeding, and do not need a clinician-prescribed diet or support for an eating disorder. Otherwise, I will use food logging and seek an individual plan.</span></label>
      {preview&&<p className="nutrition-preview">Estimated guide <strong>{format(preview.target)} kcal/day</strong> · maintenance {format(preview.maintenance)} · gym contribution {format(preview.gym_kcal)}/day averaged over the week.</p>}
      <p className="subtle">Gym calories are rough estimates and include rest periods in recorded session time. Save again after your weight or routine changes. New goals take effect today, without rewriting earlier days.</p>
      <button className="btn btn-primary" disabled={busy||day!==today}>Save monthly goal</button>{day!==today&&<p className="subtle">Switch to today to change your goal.</p>}
    </form></section>}
    {show('plan')&&<section className="mf-card nutrition-plan-section"><div className="section-heading"><h2>Meal plan</h2></div>
      {goal&&day===today&&<><div className="launch-actions"><button className="btn btn-primary" disabled={busy} onClick={()=>generate(true)}>Build with AI</button><button className="btn btn-secondary" disabled={busy} onClick={()=>generate(false)}>Build basic plan</button></div></>}
      {!plan&&goal?.settings?.default_plan&&day===today&&<button className="btn btn-secondary" disabled={busy} onClick={()=>applyPreset(goal.settings.default_plan)} style={{marginTop:12}}>Use your default plan</button>}
      <details className="mf-card" style={{marginTop:12}}><summary>Weekly plans</summary><p className="subtle">A complete day of meals to apply as-is, or set as your repeating daily default so you don't have to think about your food plan.</p>{WEEKLY_PLANS.map(preset=>{const totalKcal=SLOTS.reduce((n,slot)=>{try{return n+mealTotals(preset.meals[slot].items,foods).kcal;}catch{return n;}},0);const isDefault=goal?.settings?.default_plan===preset.id;return <div className="mf-card" key={preset.id} style={{marginTop:8}}><div className="row between"><strong>{preset.name}</strong>{isDefault&&<span className="badge badge-neutral">Your default</span>}</div><p className="subtle" style={{margin:'4px 0'}}>{preset.description}</p><p className="subtle">≈ {format(totalKcal)} kcal/day</p><ul style={{fontSize:13,margin:'6px 0'}}>{SLOTS.map(slot=><li key={slot}><b>{slot}</b>: {preset.meals[slot].name} — {preset.meals[slot].items.map(i=>i.grams+'g').join(' + ')}</li>)}</ul><div className="launch-actions"><button className="btn btn-primary" disabled={busy||day!==today} onClick={()=>applyPreset(preset.id)}>Use today</button><button className="btn btn-secondary" disabled={busy||day!==today} onClick={()=>setDefaultPlan(preset.id)}>{isDefault?'Keep as default':'Set as daily default'}</button></div></div>;})}</details>
      {plan&&!planCompatible&&<p className="nutrition-notice">This saved plan does not match your meal preference. Rebuild today’s plan for the updated choices. Your logged food stays unchanged.</p>}
      {plan&&planCompatible&&<>{goal?.result?.target!=null&&plan.target!==goal.result.target&&<p className="subtle">Your guide has changed; rebuild the plan.</p>}<div className="nutrition-plan-grid">{plan.plan.map((m,index)=><Fragment key={m.slot}><article className="nutrition-meal"><div className="nutrition-meal-heading"><span className="nutrition-eyebrow">{m.slot}</span><button className="btn btn-ghost nutrition-shuffle-one" aria-label={`Shuffle ${m.slot}`} disabled={busy||day!==today} onClick={()=>shuffle(m.slot)}>↻ Shuffle</button></div><h3>{m.name}</h3><strong>{format(m.kcal)} <small>kcal</small></strong><p className="subtle">{format(m.protein)} g protein · {format(m.carbs)} g carbs · {format(m.fat)} g fat</p><div className="nutrition-meal-thumbs">{m.items.map((i,n)=><FoodImage key={n} foodId={i.food_id}/>)}</div><details open><summary>Ingredients & portions</summary><ul>{m.items.map((i,n)=><li className="nutrition-food-row" key={n}><FoodImage foodId={i.food_id}/><span>{format(i.grams)} g {foods.find(f=>f.id===i.food_id)?.name}</span></li>)}</ul>{m.preparation&&<p>{m.preparation}</p>}</details><div className="nutrition-plan-actions"><button type="button" className="btn btn-primary" disabled={busy} onClick={()=>openPlanReview(m)}>Log meal</button><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>useQuick(m)}>Adjust</button></div></article>{index===1&&<div className="nutrition-shuffle-center"><button className="btn btn-primary" disabled={busy||day!==today} onClick={()=>shuffle('all')}>↻ Shuffle all meals</button></div>}</Fragment>)}</div></>}
      {!plan&&!goal&&<p className="subtle">Save your goal above to generate a plan. The meal builder below works without a goal.</p>}
    </section>}
    {nutrientEntry&&<DiaryNutrientsDialog data={diaryNutrients(nutrientEntry,foods)} onClose={()=>setNutrientEntry(null)}/>}
    {addFoodOpen&&<AddFoodSheet day={day} feedback={addFeedback} onClose={()=>{if(!busy)setAddFoodOpen(false);}} onSearch={()=>{setAddFoodOpen(false);openAddFood();}} onCamera={()=>selectFoodPhoto(photoInput)} onGallery={()=>selectFoodPhoto(galleryInput)} onVoice={()=>{setAddFoodOpen(false);if(isLiveCoachOpen()){setError('End your Live coach session before using voice commands.');return;}setQuickVoiceOpen(true);}} recentContent={<><QuickMeals recent={recent} favourites={favourites} saved={saved} day={day} busy={busy} onUse={meal=>{setAddFoodOpen(false);useQuick(meal);}} onLog={logQuick} onRemove={removeFavourite}/></>}/>}
    {quickVoiceOpen&&<Suspense fallback={<p role="status">Opening voice?</p>}><QuickCommand defaultDay={day} onClose={()=>setQuickVoiceOpen(false)}/></Suspense>}
    {planReview&&<PlannedMealReview meal={planReview.meal} day={planReview.day} foods={foods} busy={busy} onClose={()=>{if(!busy)setPlanReview(null);}} onConfirm={confirmPlanMeal} onAdjust={meal=>{setPlanReview(null);useQuick(meal);}}/>}
    {photoProduct&&photoPreview&&<ProductScanSheet preview={photoPreview} product={photoProduct} defaultDay={day} maxDay={today} onClose={()=>{setPhotoProduct(null);setPhotoResult(null);setPhotoPreview(null);}} onLog={logPhotoProduct} />}
    {(photoBusy||photoResult||photoError)&&photoPreview&&!photoProduct&&<MealScanSheet preview={photoPreview} busy={photoBusy} error={photoError} items={photoItems||[]} foods={foods} defaultDay={day} onClose={()=>{setPhotoResult(null);setPhotoPreview(null);setPhotoItems(null);setPhotoError('');}} onPatch={patchPhotoItem} onAdd={addPhotoItem} onRemove={removePhotoItem} onSave={savePhotoMeal} />}
    {show('builder')&&<section className="mf-card nutrition-builder-section" id="meal-builder">
      {correcting?<CorrectionForm correcting={correcting} setCorrecting={setCorrecting} foods={foods} busy={busy} onSave={saveCorrection} onCancel={()=>setCorrecting(null)}/>
      :editingId&&cardById(editingId)?<MealEditor card={cardById(editingId)} foods={buildFoods} meals={[...presets,...saved]} busy={busy} online={sync.online} day={day} estimate={cardKcal(cardById(editingId))} onPatch={patch=>patchCard(editingId,patch)} onLog={logFromEditor} onSave={saveCard} onFavourite={saveFavourite} onTemplate={saveMeal} onCancel={cancelCardEdit}/>
      :<><h2>Meal builder</h2><div className="meal-cards">{cards.map(card=><article key={card.id} className="meal-builder-card"><span className="nutrition-eyebrow">{card.slot}</span><strong>{card.name||'New meal'}</strong>{card.name.trim()&&<p className="subtle" style={{margin:0}}>{cardKcal(card)}</p>}<div style={{display:'flex',gap:6,flexWrap:'wrap'}}><button type="button" className="btn btn-ghost" onClick={()=>setEditingId(card.id)}>Edit</button>{!card.eaten&&<button type="button" className="btn btn-primary" disabled={busy} onClick={()=>toggleEaten(card)}>Log</button>}</div>{cards.length>4&&<button type="button" className="btn btn-ghost" onClick={()=>removeCard(card.id)}>Remove</button>}{card.eaten&&<div style={{position:'absolute',inset:0,background:'rgba(16,185,129,0.22)',borderRadius:14,display:'flex',alignItems:'center',justifyContent:'center',zIndex:1}}><span style={{fontSize:44,color:'#10b981',lineHeight:1}}>✓</span><button type="button" className="btn btn-ghost" onClick={()=>toggleEaten(card)} aria-label="Unlog this meal" style={{position:'absolute',top:6,right:6,minHeight:36,width:36,padding:0,fontSize:16}}>✕</button></div>}</article>)}</div><button type="button" className="btn btn-ghost" onClick={addCard}>+ Add extra meal</button></>}
      {saved.length>0&&<details><summary>Manage saved meals · {saved.length}</summary>{saved.map(m=><div className="nutrition-log" key={m.id}><span>{m.name}</span><button className="btn btn-ghost" disabled={busy} onClick={()=>action(async()=>{const {error}=await supabase.from('saved_meals').delete().eq('id',m.id).eq('user_id',userId);if(error)throw Error('Could not remove template.');setSaved(v=>v.filter(s=>s.id!==m.id));})}>Remove template</button></div>)}</details>}
    </section>}


    {section==='weight'&&<section className="mf-card"><h2>Weight check-ins</h2><p className="subtle">Follow the trend over several weeks. A check-in does not automatically change your calorie guide.</p><form className="nutrition-form" onSubmit={e=>{e.preventDefault();action(async()=>{const weight=Number(weighIn);if(!Number.isFinite(weight)||weight<35||weight>300)throw Error('Enter a weight between 35 and 300 kg.');const {error}=await supabase.from('body_metrics').upsert({client_id:userId,metric_date:day,weight_kg:weight},{onConflict:'client_id,metric_date'});if(error)throw Error('Could not save your check-in.');setWeights(v=>[{metric_date:day,weight_kg:weight},...v.filter(w=>w.metric_date!==day)].sort((a,b)=>b.metric_date.localeCompare(a.metric_date)).slice(0,12));setWeighIn('');setNotice('Weight check-in saved. Update your current weight in Edit goals when you want to recalculate the guide.');});}}><label>Weight on {day} · kg<input type="number" inputMode="decimal" min="35" max="300" step="0.1" required value={weighIn} onChange={e=>setWeighIn(e.target.value)}/></label><button className="btn btn-secondary" disabled={busy}>Save weight check-in</button></form><details><summary>Recent check-ins · {weights.length}</summary>{weights.map(w=><div className="nutrition-log" key={w.metric_date}><span>{w.metric_date}</span><strong>{w.weight_kg} kg</strong></div>)}</details></section>}
    {section==='sources'&&<section className="mf-card nutrition-sources"><h2>How the estimates work & food sources</h2><p>GymIQ uses a general resting-energy equation, your non-gym activity and an estimated net gym contribution. Recorded sessions use the last 28 days and exclude cancelled or implausibly long sessions. These estimates are refreshed when you save goals; workout calories are not added again as food credits.</p><p>A 30-day weight-change model uses 7,700 kcal per kg. Real changes are not linear. The planner caps its estimated deficit at 500 kcal/day, 25% of maintenance, and a floor of the higher of estimated resting needs or 1,500 kcal/day. These are product guardrails, not a guarantee that a diet is appropriate for you.</p><p>Food values come from <a href="https://fdc.nal.usda.gov/download-datasets/" target="_blank" rel="noreferrer">USDA FoodData Central SR Legacy</a>. Actual brands, portions and cooking methods vary. Use packaging values for unlisted foods. Presets follow everyday balanced-meal patterns, not a clinically approved diet.</p><p><a href="https://pacompendium.com/conditioning-exercise/" target="_blank" rel="noreferrer">Activity estimate source</a> · <a href="https://www.canada.ca/en/health-canada/services/food-guide/eating-support/cooking/make-healthy-meals-plate.html" target="_blank" rel="noreferrer">Balanced meal guidance</a></p></section>}
    {section==='insights'&&<Suspense fallback={<p role="status">Opening insights…</p>}><AiReviewCard domain="nutrition"/></Suspense>}
    <input ref={photoInput} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={onPhotoFile} />
    <input ref={galleryInput} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={onPhotoFile} />
    <dialog ref={goalDialog} className="session-discard-dialog" aria-labelledby="goal-prompt-title" onCancel={()=>setGoalDismissed(true)}>
      <h2 id="goal-prompt-title">Set your monthly goal</h2>
      <p>Please set your monthly goal before you use the Calorie Bank. Your goal gives the planner a calorie target for your meal plan.</p>
      <div className="launch-actions">
        <button type="button" className="btn btn-primary" onClick={()=>{goalDialog.current?.close();onSectionChange('goals');}}>Set monthly goal</button>
        <button type="button" className="btn btn-ghost" onClick={()=>{goalDialog.current?.close();setGoalDismissed(true);}}>Not now</button>
      </div>
    </dialog>
  </div>;
}



