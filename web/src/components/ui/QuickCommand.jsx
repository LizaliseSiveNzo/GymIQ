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
  <span className="quick-food-copy"><strong>{food.name}</strong><small>{grams} g · {Math.round(food.kcal)} kcal (estimate)</small></span>
  <input type="radio" name="quick-food" checked={selected} disabled={disabled} onChange={()=>onSelect(food.id)}/>
 </label>;
}

// Quick commands are parsed locally; nothing is recorded until the user confirms.
export default function QuickCommand({onClose,defaultDay}) {
 const dialog=useRef(null),voice=useRef(null),request=useRef(null),mounted=useRef(true),textRef=useRef(''),startedByPointer=useRef(false),pointerStarted=useRef(0);
 const [commandDay]=useState(()=>defaultDay||localDay());
 const [text,setText]=useState(''),[listening,setListening]=useState(false),[result,setResult]=useState(null),[reviewGrams,setReviewGrams]=useState(''),[selected,setSelected]=useState(''),[slot,setSlot]=useState('snack'),[busy,setBusy]=useState(''),[error,setError]=useState(''),[saved,setSaved]=useState(null),[attempted,setAttempted]=useState(false);
 textRef.current=text;
 const stop=useCallback(()=>{voice.current?.abort();voice.current=null;setListening(false);},[]);
 const listen=useCallback(async()=>{
  if(!speechRecognitionClass()){setError('Voice input is unavailable here. Type your command below.');return;}
  if(!await requestAiConsent('dictation')||!mounted.current)return;
  const prefix=textRef.current.trim();
  stop();setError('');setResult(null);
  setListening(true);
  try{voice.current=startCoachDictation({silenceMs:10000,onText:value=>{if(mounted.current)setText([prefix,value].filter(Boolean).join(' '));},onError:value=>{if(mounted.current){setError(value);setListening(false);}},onEnd:()=>{voice.current=null;if(mounted.current)setListening(false);}});}catch(e){setListening(false);setError(e.message);}
 },[stop]);
 useEffect(()=>{
  mounted.current=true;if(dialog.current&&!dialog.current.open)dialog.current.showModal();listen();
  const hidden=()=>{if(document.hidden)stop();};const revoked=()=>{if(!getAiConsent())stop();};document.addEventListener('visibilitychange',hidden);window.addEventListener('gymiq-ai-consent-changed',revoked);window.addEventListener('storage',revoked);
  return()=>{mounted.current=false;document.removeEventListener('visibilitychange',hidden);window.removeEventListener('gymiq-ai-consent-changed',revoked);window.removeEventListener('storage',revoked);voice.current?.abort();voice.current=null;};
 },[listen,stop]);
 function close(){if(busy)return;stop();onClose();}
 async function review(e){
  e.preventDefault();if(busy||!text.trim())return;
  stop();setError('');setResult(null);setSaved(null);setBusy('review');request.current=null;setAttempted(false);
  try{const {prepareQuickCommand}=await import('../../lib/quickCommand.js');const value=await prepareQuickCommand(text.trim(),{day:commandDay});if(!mounted.current)return;setResult(value);setReviewGrams(String(value.grams||''));setSelected('');setSlot(value.slot||'snack');}
  catch(e){if(mounted.current)setError(e.message||'Could not prepare that command. Please try again.');}
  finally{if(mounted.current)setBusy('');}
 }
 async function confirm(){
  if(!selected||busy||!Number.isFinite(Number(reviewGrams))||Number(reviewGrams)<1||Number(reviewGrams)>1500)return;
  setError('');setBusy('save');setAttempted(true);request.current ||= crypto.randomUUID();
  try{const {executeQuickCommand}=await import('../../lib/quickCommand.js');const value=await executeQuickCommand({client:supabase,foodId:selected,grams:Number(reviewGrams),slot,day:result.day,requestId:request.current});if(mounted.current)setSaved(value);}
  catch(e){if(mounted.current)setError(e.message||'Could not save. Check your connection and retry.');}
  finally{if(mounted.current)setBusy('');}
 }
 const grams=Number(reviewGrams),validGrams=reviewGrams.trim()!==''&&Number.isFinite(grams)&&grams>=1&&grams<=1500;
 const options=(result?.options||[]).map(food=>({...food,kcal:validGrams?food.kcalPer100*grams/100:food.kcal})),chosen=options.find(food=>food.id===selected);
 return <dialog ref={dialog} className="quick-command" aria-labelledby="quick-command-title" onCancel={e=>{e.preventDefault();close();}}>
  <div className="quick-command-head"><div><h2 id="quick-command-title">Quick command</h2><small>Food diary · {commandDay}</small></div><button type="button" className="quick-command-close" aria-label="Close quick command" onClick={close} disabled={!!busy}>×</button></div>
  {saved?<div className="quick-command-success" role="status"><strong>Added to your food diary</strong><p>{saved.grams} g {saved.name} · {saved.slot} · {saved.day}</p><button type="button" className="quick-command-primary" onClick={close}>Done</button></div>:<>
   <form onSubmit={review}>
    <div className="quick-command-actions"><div className="command-signal" aria-hidden="true">{Array.from({length:29},(_,i)=><i key={i} style={{height:8+Math.round(22*Math.sin(i*1.9)**2),animationDelay:-i*.12+'s'}}/>)}</div><button type="button" className={`quick-command-mic${listening?' is-listening':''}`} disabled={!!busy||attempted} aria-label={listening?'Stop listening':'Start listening'} aria-pressed={listening} onPointerDown={e=>{if(e.button!==0)return;pointerStarted.current=Date.now();if(!listening){startedByPointer.current=true;listen();}}} onPointerCancel={()=>{startedByPointer.current=false;pointerStarted.current=0;}} onClick={e=>{const held=e.detail>0&&pointerStarted.current&&Date.now()-pointerStarted.current>500;pointerStarted.current=0;if(startedByPointer.current){startedByPointer.current=false;return;}if(held&&listening)return;if(listening)voice.current?.stop();else listen();}}>
     <span aria-hidden="true">G<span>IQ</span></span></button><span role="status">{listening?'Listening · tap to stop':'Tap or hold to speak'}</span></div>
    {listening&&<small className="quick-command-privacy">Speech may go to your phone or browser’s speech provider.</small>}
    <textarea id="quick-command-input" aria-label="Quick command" value={text} maxLength={2000} rows={2} disabled={!!busy||attempted} placeholder="Try two boiled eggs or 150 g of pap…" onChange={e=>{setText(e.target.value);setResult(null);}} />
    {!attempted&&<button type="submit" className="quick-command-primary" disabled={!!busy||!text.trim()}>{busy==='review'?'Finding food…':'Review'}</button>}
   </form>
   {error&&<p className="quick-command-error" role="alert">{error}</p>}
   {result&&<section className="quick-command-review" aria-label="Review food">
    {result.message&&<p>{result.message}</p>}
    {options.length>0&&<><label className="quick-command-slot">{result.estimatedPortion?'Estimated edible weight (g)':'Weight (g)'}<input type="number" min="1" max="1500" step="any" value={reviewGrams} disabled={attempted} onChange={e=>setReviewGrams(e.target.value)}/></label><p className="quick-command-label">Choose the right food</p><div className="quick-command-options">{options.map(food=><QuickFoodOption key={food.id} food={food} grams={validGrams?grams:result.grams} selected={food.id===selected} disabled={attempted} onSelect={setSelected}/>)}</div>
    <label className="quick-command-slot">Meal<select value={slot} disabled={attempted} onChange={e=>setSlot(e.target.value)}><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="snack">Snack</option><option value="dinner">Dinner</option></select></label>
    {chosen&&validGrams&&<p className="quick-command-date">Log {grams} g to {slot} · {result.day}</p>}
    <button type="button" className="quick-command-primary" disabled={!chosen||!validGrams||!!busy} onClick={confirm}>{busy==='save'?'Saving…':attempted?'Retry saving':'Confirm & log food'}</button></>}
   </section>}
  </>}
 </dialog>;
}
