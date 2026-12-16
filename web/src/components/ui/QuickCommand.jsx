import {markFeature} from '../../lib/featureResearch.js';
import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import {speechRecognitionClass,startCoachDictation} from '../../lib/coachVoice.js';
import {requestAiConsent,getAiConsent} from '../../lib/aiConsent.js';
import {localDay} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import FoodImage from './FoodImage.jsx';
import './quickCommand.css';

// The label remains the touch target; the native radio keeps keyboard access.
export function QuickFoodOption({food,grams,selected,disabled,onSelect}){
 return <label className={`quick-command-option${selected?' selected':''}`}>
  <span className="quick-food-thumb" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10h16c0 5-3 8-8 8s-8-3-8-8ZM7 6v1m5-2v2m5-1v1"/></svg><FoodImage foodId={food.id}/></span>
  <span className="quick-food-copy"><strong>{food.name}</strong><small>{grams??'Per 100'} {food.unit||'g'} · {Math.round(food.kcal)} kcal (estimate)</small></span>
  <input type="radio" name="quick-food" checked={selected} disabled={disabled} onChange={()=>onSelect(food.id)}/>
 </label>;
}

// Quick commands are parsed locally; nothing is recorded until the user confirms.
export default function QuickCommand({onClose,defaultDay}) {
 const dialog=useRef(null),voice=useRef(null),request=useRef(null),mounted=useRef(true),textRef=useRef(''),startedByPointer=useRef(false),pointerStarted=useRef(0);
 const input=useRef(null),reviewPanel=useRef(null);
 const [commandDay]=useState(()=>defaultDay||localDay());
 const [text,setText]=useState(''),[listening,setListening]=useState(false),[result,setResult]=useState(null),[reviewAmount,setReviewAmount]=useState(''),[selected,setSelected]=useState(''),[slot,setSlot]=useState('snack'),[busy,setBusy]=useState(''),[error,setError]=useState(''),[saved,setSaved]=useState(null),[attempted,setAttempted]=useState(false);
 textRef.current=text;
 const stop=useCallback(()=>{voice.current?.abort();voice.current=null;setListening(false);},[]);
 const listen=useCallback(async()=>{
  if(!speechRecognitionClass()){setError('Voice input is unavailable here. Type your command below.');return;}
  if(!await requestAiConsent('dictation')||!mounted.current)return;
  const prefix=textRef.current.trim();
  stop();setError('');setResult(null);
  setListening(true);
  try{voice.current=startCoachDictation({silenceMs:10000,onText:value=>{if(mounted.current){setResult(null);setText([prefix,value].filter(Boolean).join(' '));}},onError:value=>{if(mounted.current){setError(value);setListening(false);}},onEnd:()=>{voice.current=null;if(mounted.current)setListening(false);}});}catch(e){setListening(false);setError(e.message);}
 },[stop]);
 useEffect(()=>{
  mounted.current=true;if(dialog.current&&!dialog.current.open)dialog.current.showModal();listen();
  const hidden=()=>{if(document.hidden)stop();};const revoked=()=>{if(!getAiConsent())stop();};document.addEventListener('visibilitychange',hidden);window.addEventListener('gymiq-ai-consent-changed',revoked);window.addEventListener('storage',revoked);
  return()=>{mounted.current=false;document.removeEventListener('visibilitychange',hidden);window.removeEventListener('gymiq-ai-consent-changed',revoked);window.removeEventListener('storage',revoked);voice.current?.abort();voice.current=null;};
 },[listen,stop]);
 const present=useCallback(value=>{
  setResult(value);setReviewAmount(String(value.grams??value.ml??''));setSelected('');setSlot(value.slot||'snack');
 },[]);
 // Preview locally after a pause. A stale import or transcript cannot overwrite
 // a newer query or any of the user's review edits.
 useEffect(()=>{
  if(!text.trim()||listening||busy||attempted||saved||result)return;
  let active=true;
  const timer=setTimeout(async()=>{
    try{
      const {prepareQuickCommand}=await import('../../lib/quickCommand.js');
      if(!active)return;
      const value=prepareQuickCommand(text,{day:commandDay});
      if(value.options.length)present(value);
    }catch{/* Explicit review can display a load error. */}
  },300);
  return ()=>{active=false;clearTimeout(timer);};
 },[text,commandDay,listening,busy,attempted,saved,result,present]);
 function close(){if(busy)return;stop();onClose();}
 async function review(e){
  e.preventDefault();if(busy||!text.trim())return;
  stop();setError('');setResult(null);setSaved(null);setBusy('review');request.current=null;setAttempted(false);
  try{const {prepareQuickCommand}=await import('../../lib/quickCommand.js');const value=await prepareQuickCommand(text.trim(),{day:commandDay});if(!mounted.current)return;present(value);input.current?.blur();
    requestAnimationFrame(()=>reviewPanel.current?.scrollIntoView({block:'nearest'}));}
  catch(e){if(mounted.current)setError(e.message||'Could not prepare that command. Please try again.');}
  finally{if(mounted.current)setBusy('');}
 }
 async function confirm(){
  if(!chosen||busy||!validAmount||Math.round(chosen.kcal)<1)return;
  setError('');setBusy('save');setAttempted(true);request.current ||= crypto.randomUUID();
  try{const {executeQuickCommand}=await import('../../lib/quickCommand.js');const value=await executeQuickCommand({client:supabase,foodId:selected,...(volume?{ml:amount}:{grams:amount}),slot,day:result.day,requestId:request.current});markFeature('quick');markFeature('food');if(mounted.current)setSaved(value);}
  catch(e){if(mounted.current)setError(e.message||'Could not save. Check your connection and retry.');}
  finally{if(mounted.current)setBusy('');}
 }
 const volume=result?.unit==='ml',unit=volume?'ml':'g',maximum=volume?3000:1500;
 const amount=Number(reviewAmount),validAmount=reviewAmount.trim()!==''&&Number.isFinite(amount)&&amount>=1&&amount<=maximum;
 const options=(result?.options||[]).map(food=>({...food,kcal:validAmount?food.kcalPer100*amount/100:food.kcalPer100})),chosen=options.find(food=>food.id===selected);
 return <dialog ref={dialog} className="quick-command" aria-labelledby="quick-command-title" onCancel={e=>{e.preventDefault();close();}}>
  <div className="quick-command-head"><div><h2 id="quick-command-title">Quick command</h2><small>Food diary · {commandDay}</small></div><button type="button" className="quick-command-close" aria-label="Close quick command" onClick={close} disabled={!!busy}>×</button></div>
  {saved?<div className="quick-command-success" role="status"><strong>Added to your food diary</strong><p>{saved.ml??saved.grams} {saved.ml?'ml':'g'} {saved.name} · {saved.slot} · {saved.day}</p><button type="button" className="quick-command-primary" onClick={close}>Done</button></div>:<>
   <form onSubmit={review}>
    <div className="quick-command-actions"><div className="command-signal" aria-hidden="true">{Array.from({length:29},(_,i)=><i key={i} style={{height:8+Math.round(22*Math.sin(i*1.9)**2),animationDelay:-i*.12+'s'}}/>)}</div><button type="button" className={`quick-command-mic${listening?' is-listening':''}`} disabled={!!busy||attempted} aria-label={listening?'Stop listening':'Start listening'} aria-pressed={listening} onPointerDown={e=>{if(e.button!==0)return;pointerStarted.current=Date.now();if(!listening){startedByPointer.current=true;listen();}}} onPointerCancel={()=>{startedByPointer.current=false;pointerStarted.current=0;}} onClick={e=>{const held=e.detail>0&&pointerStarted.current&&Date.now()-pointerStarted.current>500;pointerStarted.current=0;if(startedByPointer.current){startedByPointer.current=false;return;}if(held&&listening)return;if(listening)voice.current?.stop();else listen();}}>
     <span aria-hidden="true">G<span>IQ</span></span></button><span role="status">{listening?'Listening · tap to stop':'Tap or hold to speak'}</span></div>
    {listening&&<small className="quick-command-privacy">Speech may go to your phone or browser’s speech provider.</small>}
    <textarea ref={input} id="quick-command-input" aria-label="Quick command" value={text} maxLength={2000} rows={2} disabled={!!busy||attempted} placeholder="Try two boiled eggs or 150 g of pap…" onChange={e=>{if(listening)stop();setText(e.target.value);setResult(null);setError('');}} />
    {!attempted&&!result?.options.length&&<button type="submit" className="quick-command-primary" disabled={!!busy||!text.trim()}>{busy==='review'?'Finding food…':'Review'}</button>}
   </form>
   {error&&<p className="quick-command-error" role="alert">{error}</p>}
   {result&&<section ref={reviewPanel} className="quick-command-review" aria-label="Review food">
    {result.message&&<p role="status">{result.message}</p>}
    {options.length>0&&<>
    <p className="quick-command-label">Choose the right {volume?'drink':'food'}</p>
    <div className="quick-command-options">{options.map(food=><QuickFoodOption key={food.id} food={food} grams={validAmount?amount:null} selected={food.id===selected} disabled={attempted} onSelect={setSelected}/>)}</div>
    <label className="quick-command-slot">{volume?'Volume (ml)':result.estimatedPortion?'Estimated edible weight (g)':'Weight (g)'}
     <input type="number" inputMode="decimal" min="1" max={maximum} step="any" value={reviewAmount} disabled={attempted} onChange={e=>setReviewAmount(e.target.value)}/>
    </label>
    {chosen?.portion&&!attempted&&<div className="quick-portion">
     <button type="button" onClick={()=>setReviewAmount(String(chosen.portion))}>Use {chosen.portion} {unit}</button>
     {chosen.portion*2<=maximum&&<button type="button" onClick={()=>setReviewAmount(String(chosen.portion*2))}>Use {chosen.portion*2} {unit}</button>}
    </div>}
    {chosen&&validAmount&&Math.round(chosen.kcal)<1&&<p>This portion rounds to zero calories. The diary requires at least 1 kcal.</p>}
    <label className="quick-command-slot">Meal<select value={slot} disabled={attempted} onChange={e=>setSlot(e.target.value)}><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="snack">Snack</option><option value="dinner">Dinner</option></select></label>
    {chosen&&validAmount&&<p className="quick-command-date">Log {amount} {unit} of {chosen.name} to {slot} · {result.day}</p>}
    <button type="button" className="quick-command-primary" disabled={!chosen||!validAmount||Math.round(chosen.kcal)<1||!!busy} onClick={confirm}>{busy==='save'?'Saving…':attempted?'Retry saving':'Confirm & log food'}</button></>}
   </section>}
  </>}
 </dialog>;
}
