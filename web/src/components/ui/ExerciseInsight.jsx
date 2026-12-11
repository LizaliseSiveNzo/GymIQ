import {useEffect, useRef, useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import images from '../../lib/exerciseImages.json';
import './exerciseInsight.css';

const CACHE='gymiq_exercise_insight_catalog_v1';
let memory=null;
export function useInsightCatalog(enabled=true){
 const [state,setState]=useState(()=>{if(memory)return {data:memory};try{const saved=JSON.parse(localStorage.getItem(CACHE));return saved?.exercises?{data:saved}:{};}catch{return {};}});
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{if(!enabled)return;let mounted=true;(async()=>{try{const [ex,mu,eq]=await Promise.all([supabase.from('exercises').select('id,name,primary_muscle_id,secondary_muscle_fraction,equipment_ids,cue_text').eq('is_custom',false).order('name'),supabase.from('muscles').select('id,name'),supabase.from('equipment_items').select('id,name')]);if(ex.error||mu.error||eq.error)throw Error('Could not load exercises.');const data={exercises:ex.data||[],muscles:mu.data||[],equipment:eq.data||[]};memory=data;try{localStorage.setItem(CACHE,JSON.stringify(data));}catch{}if(mounted)setState({data});}catch{if(mounted)setState(s=>({...s,error:'Could not refresh the exercise library. Check your connection and try again.'}));}})();return()=>{mounted=false};},[attempt,enabled]);
 return {...state,retry:()=>setAttempt(x=>x+1)};
}
export function InsightGuide({exercise,data,onClose}){
 const [imageOpen,setImageOpen]=useState(false);const imageDialog=useRef(null);
 useEffect(()=>{if(imageOpen)imageDialog.current?.showModal();else imageDialog.current?.close();},[imageOpen]);
 const names=Object.fromEntries((data?.muscles||[]).map(x=>[x.id,x.name]));const equipment=Object.fromEntries((data?.equipment||[]).map(x=>[x.id,x.name]));const secondary=Object.keys(exercise?.secondary_muscle_fraction||{}).map(id=>names[id]||id);const image=images[exercise?.id];
 return <div className="insight-guide"><header className="insight-guide-header"><div><span className="insight-eyebrow">EXERCISE INSIGHT</span><h2>{exercise.name}</h2><p>{exercise.equipment_ids?.map(id=>equipment[id]||id).join(' · ')||'Equipment details unavailable'}</p></div><button type="button" className="insight-close" onClick={onClose} aria-label="Close exercise insight">×</button></header>
 <div className="insight-guide-hero">{image&&<button type="button" className="insight-image-button" aria-label={`Enlarge ${exercise.name} illustration`} aria-haspopup="dialog" onClick={()=>setImageOpen(true)}><img src={image.src} alt=""/><span>Enlarge ↗</span></button>}<div><span className="insight-eyebrow">PRIMARY FOCUS</span><strong>{names[exercise.primary_muscle_id]||exercise.primary_muscle_id||'Not available'}</strong>{secondary.length>0&&<><span className="insight-eyebrow">ALSO WORKS</span><p>{secondary.join(' · ')}</p></>}</div></div>
 {image&&<dialog ref={imageDialog} className="insight-image-dialog" aria-label={`${exercise.name} illustration`} onClose={()=>setImageOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setImageOpen(false)}}><header><strong>{exercise.name}</strong><button type="button" className="insight-close" onClick={()=>setImageOpen(false)} aria-label="Close illustration">×</button></header><img src={image.src} alt={`${exercise.name} exercise illustration`}/></dialog>}
 <section><h3>How to do it</h3><p>{exercise.cue_text||'Instructions are not available for this exercise yet.'}</p></section><section><h3>Watch the movement</h3><a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(exercise.name+' exercise proper form')}`} target="_blank" rel="noopener noreferrer" className="insight-video">Search YouTube for form videos ↗</a><p className="insight-note">YouTube results are not reviewed by GymIQ.</p></section></div>;
}
export function SessionExerciseInsight({item}){
 const [open,setOpen]=useState(false);const {data,error,retry}=useInsightCatalog(open);const dialog=useRef(null);const exercise=data?.exercises.find(x=>x.id===item.exerciseId);
 useEffect(()=>{setOpen(false)},[item.key]);useEffect(()=>{if(open)dialog.current?.showModal();else dialog.current?.close();},[open]);
 return <><button type="button" className="insight-session-button" onClick={()=>setOpen(true)} aria-haspopup="dialog"><span aria-hidden="true">⌕</span><span><strong>Exercise insight</strong><small>Form, muscles & more</small></span><b>↗</b></button><dialog ref={dialog} className="insight-dialog" onClose={()=>setOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setOpen(false)}} aria-label={`${item.name} exercise insight`}>{exercise?<InsightGuide exercise={exercise} data={data} onClose={()=>setOpen(false)}/>:<div className="insight-guide"><header className="insight-guide-header"><h2>{item.name}</h2><button className="insight-close" onClick={()=>setOpen(false)} aria-label="Close exercise insight">×</button></header><p>{error?'Exercise details are unavailable.':data?'No guide is available for this exercise yet.':'Loading exercise insight…'}</p>{error&&<button type="button" onClick={retry}>Try again</button>}</div>}<button type="button" className="insight-done" onClick={()=>setOpen(false)}>Back to workout</button></dialog></>;
}

