import {useEffect, useRef, useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import images from '../../lib/exerciseImages.json';
import './exerciseInsight.css';
import './insightResults.css';

const CACHE='gymiq_exercise_insight_catalog_v1';
let memory=null;
export function useInsightCatalog(enabled=true){
 const [state,setState]=useState(()=>{if(memory)return {data:memory};try{const saved=JSON.parse(localStorage.getItem(CACHE));return saved?.exercises?{data:saved}:{};}catch{return {};}});
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{if(!enabled)return;let mounted=true;(async()=>{try{const [ex,mu,eq]=await Promise.all([supabase.from('exercises').select('id,name,primary_muscle_id,secondary_muscle_fraction,equipment_ids,cue_text,setup_notes').eq('is_custom',false).order('name'),supabase.from('muscles').select('id,name'),supabase.from('equipment_items').select('id,name')]);if(ex.error||mu.error||eq.error)throw Error('Could not load exercises.');const data={exercises:ex.data||[],muscles:mu.data||[],equipment:eq.data||[]};memory=data;try{localStorage.setItem(CACHE,JSON.stringify(data));}catch{}if(mounted)setState({data});}catch{if(mounted)setState(s=>({...s,error:'Could not refresh the exercise library. Check your connection and try again.'}));}})();return()=>{mounted=false};},[attempt,enabled]);
 return {...state,retry:()=>setAttempt(x=>x+1)};
}
export function InsightGuide({exercise,data,onClose}){
 const [imageOpen,setImageOpen]=useState(false);const imageDialog=useRef(null);
 const [videos,setVideos]=useState([]);const [videoState,setVideoState]=useState('loading');const [attempt,setAttempt]=useState(0);
 useEffect(()=>{if(imageOpen)imageDialog.current?.showModal();else imageDialog.current?.close();},[imageOpen]);
 useEffect(()=>{let mounted=true;setVideos([]);setVideoState('loading');(async()=>{try{const {data:result,error}=await supabase.functions.invoke('insight-search',{body:{exercise_id:exercise.id}});if(error||!Array.isArray(result?.videos))throw Error();if(mounted){setVideos(result.videos.filter(v=>/^[A-Za-z0-9_-]{11}$/.test(v.id)&&typeof v.title==='string'));setVideoState('ready');}}catch{if(mounted)setVideoState('error');}})();return()=>{mounted=false};},[exercise.id,attempt]);
 const names=Object.fromEntries((data?.muscles||[]).map(x=>[x.id,x.name]));const equipment=Object.fromEntries((data?.equipment||[]).map(x=>[x.id,x.name]));const secondary=Object.keys(exercise?.secondary_muscle_fraction||{}).map(id=>names[id]||id);const image=images[exercise?.id];
 return <div className="insight-guide"><header className="insight-guide-header"><div><span className="insight-eyebrow">EXERCISE INSIGHT</span><h2>{exercise.name}</h2><p>{exercise.equipment_ids?.map(id=>equipment[id]||id).join(' · ')||'Equipment details unavailable'}</p></div><button type="button" className="insight-close" onClick={onClose} aria-label="Close exercise insight">×</button></header>
 {image&&<dialog ref={imageDialog} className="insight-image-dialog" aria-label={`${exercise.name} illustration`} onClose={()=>setImageOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setImageOpen(false)}}><header><strong>{exercise.name}</strong><button type="button" className="insight-close" onClick={()=>setImageOpen(false)} aria-label="Close illustration">×</button></header><img src={image.src} alt={`${exercise.name} exercise illustration`}/></dialog>}
 <section className="insight-essentials"><span className="insight-eyebrow">THE ESSENTIALS</span><h3>How to do it</h3><p>{exercise.cue_text||'Instructions are not available for this exercise yet.'}</p></section>
 <section className="insight-videos"><div className="insight-videos-heading"><div><span className="insight-eyebrow">LEARN BY WATCHING</span><h3>Watch the movement</h3></div>{videos.length>1&&<span>SWIPE →</span>}</div>
 {videoState==='loading'&&<p role="status">Finding videos…</p>}
 {videoState==='error'&&<p role="status">Videos are temporarily unavailable. <button type="button" onClick={()=>setAttempt(n=>n+1)}>Try again</button></p>}
 {videoState==='ready'&&videos.length===0&&<p>No video results found for this exercise yet.</p>}
 {videos.length>0&&<div className="insight-video-rail" tabIndex="0" aria-label="Exercise video examples">{videos.map(video=><a key={video.id} className="insight-video-card" href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener noreferrer"><span className="insight-video-image"><img src={`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/><span aria-hidden="true">▶</span></span><strong>{video.title}</strong><small>YouTube ↗</small></a>)}</div>}
 <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(exercise.name+' exercise proper form')}`} target="_blank" rel="noopener noreferrer" className="insight-search-youtube">Search more on YouTube ↗</a><p className="insight-note">Video results are found with DeepSeek and are not reviewed by GymIQ.</p></section>
 <div className="insight-guide-hero">{image&&<button type="button" className="insight-image-button" aria-label={`Enlarge ${exercise.name} illustration`} aria-haspopup="dialog" onClick={()=>setImageOpen(true)}><img src={image.src} alt=""/><span>Enlarge ↗</span></button>}<div><span className="insight-eyebrow">PRIMARY FOCUS</span><strong>{names[exercise.primary_muscle_id]||exercise.primary_muscle_id||'Not available'}</strong>{secondary.length>0&&<><span className="insight-eyebrow">ALSO WORKS</span><p>{secondary.join(' · ')}</p></>}</div></div>
 <details className="insight-more"><summary>Explore technique & more <span aria-hidden="true">＋</span></summary><p>{exercise.setup_notes||'More technique details are not available yet.'}</p><p>Use a comfortable range of motion and stop if you feel pain.</p></details></div>;
}
export function SessionExerciseInsight({item}){
 const [open,setOpen]=useState(false);const {data,error,retry}=useInsightCatalog(open);const dialog=useRef(null);const exercise=data?.exercises.find(x=>x.id===item.exerciseId);
 useEffect(()=>{setOpen(false)},[item.key]);useEffect(()=>{if(open)dialog.current?.showModal();else dialog.current?.close();},[open]);
 return <><button type="button" className="insight-session-button" onClick={()=>setOpen(true)} aria-haspopup="dialog"><span aria-hidden="true">⌕</span><span><strong>Exercise insight</strong><small>Form, muscles & more</small></span><b>↗</b></button><dialog ref={dialog} className="insight-dialog" onClose={()=>setOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setOpen(false)}} aria-label={`${item.name} exercise insight`}>{exercise?<InsightGuide exercise={exercise} data={data} onClose={()=>setOpen(false)}/>:<div className="insight-guide"><header className="insight-guide-header"><h2>{item.name}</h2><button className="insight-close" onClick={()=>setOpen(false)} aria-label="Close exercise insight">×</button></header><p>{error?'Exercise details are unavailable.':data?'No guide is available for this exercise yet.':'Loading exercise insight…'}</p>{error&&<button type="button" onClick={retry}>Try again</button>}</div>}<button type="button" className="insight-done" onClick={()=>setOpen(false)}>Back to workout</button></dialog></>;
}
