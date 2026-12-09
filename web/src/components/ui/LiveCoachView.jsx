import {useEffect, useRef, useState} from 'react';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import './geminiLiveCoach.css';

const icons = {
  mic: <><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6"/></>,
  camera: <><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/></>,
  flip: <><path d="M4 8a8 8 0 0 1 13-2l2 2M20 16a8 8 0 0 1-13 2l-2-2"/><path d="M19 4v4h-4M5 20v-4h4"/><rect x="9" y="9" width="6" height="6" rx="1"/></>,
  captions: <><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 10a2 2 0 1 0 0 4M18 10a2 2 0 1 0 0 4"/></>,
  transcript: <><path d="M4 5h16v12H9l-5 3z"/><path d="M8 9h8M8 13h6"/></>,
  end: <><path d="M4 15c4-5 12-5 16 0M4 15l2 3 3-2-1-2M20 15l-2 3-3-2 1-2"/></>,
  close: <path d="M5 5l14 14M19 5 5 19"/>,
};
function Icon({name, off=false}){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}{off&&<path d="M3 3l18 18"/>}</svg>;}
function haptic(){try{navigator.vibrate?.(8);}catch{/* Optional feedback. */}}
function Control({name,label,active,disabled,onClick,danger}){return <button type="button" className={`live-control${active?' is-active':''}${danger?' is-danger':''}`} aria-label={label} aria-pressed={danger?undefined:active} disabled={disabled} onClick={()=>{haptic();onClick();}}><span><Icon name={name} off={(name==='mic'||name==='camera')&&!active}/></span><small>{danger?'End':name==='mic'?'Mic':name==='camera'?'Camera':name==='captions'?'Captions':'Transcript'}</small></button>;}

function MovementTracking({cameraAvailable,cameraEnabled,exercise='',view={status:'off',reps:0},onChange,sound=true,onSound,onTestSound}){
 if(!cameraEnabled)return null;
 const status=view.status==='loading'?'Starting movement tracking…':view.status==='error'?'Movement tracking unavailable. Check your connection and try again.':view.status==='tracking'?(view.reps>=3?`${view.reps} estimated reps · three-rep guide complete`:`Tracking · ${view.reps}/3 reps`):'Step back so your body is visible.';
 return <details className="live-movement"><summary>Movement tracking{exercise?` · ${view.status==='tracking'?`${Math.min(view.reps,3)}/3`:view.status==='loading'?'Starting':'Waiting'}`:''}</summary><p>For squats and push-ups. Start upright and complete three reps. The counter keeps going afterwards. Keep your whole body in frame with good lighting.</p><p>Reps are estimates; the coach sees occasional camera frames, not a continuous form assessment.</p><label>Exercise <select value={exercise} disabled={!cameraAvailable} onChange={e=>{onChange?.(e.target.value);if(e.target.value)e.currentTarget.closest('details').open=false;}}><option value="">Off</option><option value="Squat">Squat</option><option value="Push-Up">Push-up</option></select></label>{exercise&&<><label className="live-rep-sound"><span>Rep sounds</span><input type="checkbox" checked={sound} onChange={e=>onSound?.(e.target.checked)}/></label><p className="live-rep-status" role="status"><span className={`live-rep-dot${view.status==='tracking'?' is-tracking':''}`}/>{status}</p><small>Bell tones mark the bottom and completed reps.</small> {sound&&<button type="button" className="live-test-sound" onClick={onTestSound}>Test sound</button>}</>}</details>;
}

function RepCounter({reps=0}){
 return <div className="live-rep-counter" aria-label={`${reps} estimated reps`}><span>REPS</span><strong aria-hidden="true">{reps}</strong></div>;
}

function ProposalDetails({proposal}){
 const p=proposal.payload||{};
 const meals=proposal.kind==='meal_plan'?(p.meals||[]):['meal','log_food'].includes(proposal.kind)?[p]:[];
 if(!meals.length)return null;
 return <details className="live-workout-review" open><summary>Review food and portions</summary>{meals.map((meal,i)=><div key={`${meal.slot}-${i}`}><strong>{meal.slot} · {meal.name}</strong><ul>{(meal.items||[]).map(item=><li key={item.food_id}>{foods.find(food=>food.id===item.food_id)?.name||'Food'} · {item.grams} g</li>)}</ul></div>)}</details>;
}

// Non-modal companion for active sessions. Only the bubble, preview and open
// controls receive pointer events; the workout remains usable underneath.
export function FloatingLiveCoachView({status,activity,closing,cameraAvailable,cameraEnabled,cameraFacing='user',cameraSwitching=false,micAvailable,muted,caption,transcript,cards,error,timeLeft,unlimited=false,videoRef,presenceRef,onMute,onCamera,onSwitchCamera,onClose,onApply,poseExercise,poseView,poseSound,onPoseSound,onPoseTestSound,onPoseExercise,initiallyOpen=false}){
 const [open,setOpen]=useState(initiallyOpen),[position,setPosition]=useState(null),[dismissed,setDismissed]=useState([]),[largeCamera,setLargeCamera]=useState(false);
 const bubble=useRef(null),drag=useRef(null),suppressClick=useRef(false),panel=useRef(null);
 const visible=cards.filter(card=>!dismissed.includes(card.key));
 const stateLabel=status==='reconnecting'?'Reconnecting':status==='connecting'||status==='idle'?'Connecting':status==='ended'?'Call ended':activity==='speaking'?'Speaking':activity==='thinking'?'Thinking':activity==='hearing'?'Hearing you':'Listening';
 const isLeft=position ? position.x<(typeof window==='undefined'?0:window.innerWidth/2) : false;
 const isLower=position && typeof window!=='undefined' && position.y>(window.innerHeight-(cameraEnabled?156:100))/2;
 const positionStyle=position?{left:position.x,top:position.y,right:'auto','--floating-room-above':`${Math.max(80,position.y-12)}px`,'--floating-room-below':`${Math.max(80,window.innerHeight-position.y-(cameraEnabled?156:100))}px`}:undefined;
 useEffect(()=>{if(error)setOpen(true);},[error]);
 useEffect(()=>{if(!position)return;const clamp=()=>setPosition(p=>p?{x:Math.min(Math.max(8,p.x),Math.max(8,window.innerWidth-72)),y:Math.min(Math.max(8,p.y),Math.max(8,window.innerHeight-180))}:p);window.addEventListener('resize',clamp);return()=>window.removeEventListener('resize',clamp);},[!!position]);
 function pointerDown(e){
  if(e.button!==undefined&&e.button!==0)return;
  suppressClick.current=false;
  const rect=bubble.current.getBoundingClientRect();
  drag.current={x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,moved:false};
  e.currentTarget.setPointerCapture?.(e.pointerId);
 }
 function pointerMove(e){
  const d=drag.current;if(!d)return;
  const dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(Math.abs(dx)+Math.abs(dy)>8)d.moved=true;
  if(d.moved)setPosition({x:Math.min(Math.max(8,d.left+dx),Math.max(8,window.innerWidth-72)),y:Math.min(Math.max(8,d.top+dy),Math.max(8,window.innerHeight-180))});
 }
 function pointerUp(){if(drag.current?.moved){suppressClick.current=true;haptic();}drag.current=null;}
 function toggle(){if(suppressClick.current){suppressClick.current=false;return;}haptic();setOpen(v=>!v);}
 return <section className={`floating-live${closing?' is-closing':''}${isLeft?' is-left':''}${isLower?' is-lower':''}${cameraEnabled?' has-camera':''}`} aria-label="Live coach during workout" style={positionStyle} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);bubble.current?.focus();}}}>
  <button type="button" ref={bubble} className={`floating-live-bubble is-${activity}`} aria-label={`Live coach: ${stateLabel}${visible.length?`, ${visible.length} update${visible.length===1?'':'s'}`:''}`} aria-expanded={open} aria-controls="floating-live-controls" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{drag.current=null;}} onClick={toggle}>
   <span className="floating-live-presence" ref={presenceRef} aria-hidden="true"><span>G<span>IQ</span></span></span>{visible.length>0&&<span className="floating-live-count" aria-hidden="true">{visible.length}</span>}
  </button>
  <span className="floating-live-state" role="status">{stateLabel}</span>
  <div className={`floating-live-camera${poseExercise?' is-pose '+(poseView?.flash?'is-rep':poseView?.status==='tracking'?'is-tracking':'is-waiting'):''}${largeCamera&&poseExercise?' is-large':''}${cameraFacing==='user'?' is-front':''}`} hidden={!cameraEnabled} aria-label="Camera preview">
   <video ref={videoRef} autoPlay playsInline muted aria-label="Your camera preview" />
   {poseExercise&&<><RepCounter reps={poseView?.reps ?? 0}/><span className="live-rep-overlay" role="status">{poseView?.status==='tracking'?`Tracking · ${poseView.reps} reps`:'Not tracking · move into view'}</span><button type="button" className="live-camera-size" onClick={()=>setLargeCamera(v=>!v)}>{largeCamera?'Minimise':'Enlarge'}</button></>}
   {!cameraAvailable&&<span className="floating-camera-status">{cameraSwitching?'Switching camera…':'Starting camera…'}</span>}
   <button type="button" className="floating-camera-flip" aria-label={cameraFacing==='user'?'Switch to rear camera':'Switch to front camera'} disabled={status!=='live'||!cameraAvailable||cameraSwitching} onClick={onSwitchCamera}><Icon name="flip"/></button>
  </div>
  {open&&<div ref={panel} id="floating-live-controls" className="floating-live-panel">
   <div className="floating-live-heading"><div><strong>Coach Live</strong><small>{stateLabel}{status==='live'?(unlimited?' · Unlimited Live time':` · ${Math.floor(timeLeft/60)}:${String(timeLeft%60).padStart(2,'0')} left`):''}</small></div><button type="button" className="floating-live-collapse" aria-label="Minimise coach controls" onClick={()=>setOpen(false)}><Icon name="close"/></button></div>
   <p className="floating-live-drag-hint">Drag the coach to move it.</p>
   {error&&<p className="floating-live-error" role="alert">{error.message}</p>}
   <div className="floating-live-actions">
    <button type="button" aria-label={micAvailable===false?'Microphone unavailable':muted?'Unmute microphone':'Mute microphone'} aria-pressed={!muted&&micAvailable!==false} disabled={status!=='live'||micAvailable===false} onClick={onMute}><Icon name="mic" off={muted||micAvailable===false}/><span>{muted?'Unmute':'Mute'}</span></button>
    <button type="button" aria-label={cameraEnabled?'Turn camera off':'Turn camera on'} aria-pressed={cameraEnabled&&cameraAvailable} disabled={cameraSwitching||(!cameraEnabled&&status!=='live')} onClick={onCamera}><Icon name="camera" off={!cameraEnabled}/><span>{cameraEnabled?'Camera off':'Camera on'}</span></button>
    <button type="button" className="floating-live-end" aria-label="End call" onClick={onClose}><Icon name="end"/><span>End</span></button>
   </div>
   <MovementTracking cameraEnabled={cameraEnabled} cameraAvailable={cameraAvailable} exercise={poseExercise} view={poseView} onChange={value=>{onPoseExercise?.(value);setLargeCamera(!!value);if(value)setOpen(false);}} sound={poseSound} onSound={onPoseSound} onTestSound={onPoseTestSound}/>
   {visible.map(card=><article className="floating-live-card" key={card.key}><div><strong>{card.title}</strong><button type="button" aria-label="Dismiss card" onClick={()=>setDismissed(v=>[...v,card.key])}><Icon name="close"/></button></div><p>{card.summary}</p>{card.kind==='proposal'&&<ProposalDetails proposal={card.proposal}/>}{card.kind==='proposal'&&card.proposal.kind==='workout'&&card.proposal.status==='draft'&&<><p>This replaces your entire training programme. Your workout history stays saved.</p><details className="live-workout-review"><summary>Review every workout</summary>{(card.proposal.payload?.generated?.days||[]).map((day,i)=><div key={`${day.label}-${i}`}><strong>{day.label} · {day.name}</strong><ul>{(day.exercises||[]).map((exercise,j)=><li key={`${exercise.exerciseId}-${j}`}>{exercise.name} · {exercise.sets} × {exercise.repMin}–{exercise.repMax}</li>)}</ul></div>)}</details></>}{card.kind==='proposal'&&card.proposal.status==='draft'&&<div className="floating-card-actions"><button type="button" onClick={()=>onApply(card.proposal,false)}>{card.proposal.kind==='workout'?'Replace programme':card.proposal.kind==='log_food'?'Confirm & log':'Confirm change'}</button><button type="button" onClick={()=>onApply(card.proposal,true)}>Discard</button></div>}</article>)}
   {!!caption&&<p className="floating-live-caption">{caption}</p>}
   <details className="floating-live-transcript"><summary>View transcript</summary><div>{transcript.length?transcript.map((turn,i)=><p key={i}><strong>{turn.speaker==='user'?'You':'Coach'}:</strong> {turn.text}</p>):<p>Your conversation will appear here as you speak.</p>}</div></details>
  </div>}
 </section>;
}

export default function LiveCoachView({status,activity,closing,cameraAvailable,cameraEnabled,cameraFacing='user',cameraSwitching=false,micAvailable,muted,caption,transcript,cards,error,timeLeft,unlimited=false,videoRef,presenceRef,onMute,onCamera,onSwitchCamera,onClose,onApply,poseExercise,poseView,poseSound,onPoseSound,onPoseTestSound,onPoseExercise}){
 const [captions,setCaptions]=useState(false),[transcriptOpen,setTranscriptOpen]=useState(false),[expanded,setExpanded]=useState(false),[corner,setCorner]=useState('top-left'),[cardIndex,setCardIndex]=useState(0),[dismissed,setDismissed]=useState([]);
 const drag=useRef(null),cardTouch=useRef(null),sheetTouch=useRef(null),camera=useRef(null),cardRef=useRef(null),lastCards=useRef(0),screen=useRef(null),sheet=useRef(null);
 const visible=cards.filter(card=>!dismissed.includes(card.key));
 useEffect(()=>{if(cards.length>lastCards.current)setCardIndex(0);lastCards.current=cards.length;},[cards.length]);
 useEffect(()=>{setCardIndex(i=>Math.max(0,Math.min(i,visible.length-1)));},[visible.length]);
 useEffect(()=>{const previous=document.activeElement;screen.current?.querySelector('button')?.focus();return()=>previous?.focus?.();},[]);
 useEffect(()=>{if(transcriptOpen)sheet.current?.querySelector('button')?.focus();},[transcriptOpen]);
 const active=visible[Math.min(cardIndex,visible.length-1)];
 const stateLabel=status==='reconnecting'?'Reconnecting…':status==='connecting'||status==='idle'?'Connecting…':status==='ended'?'Call ended':activity==='speaking'?'Speaking…':activity==='thinking'?'Thinking…':activity==='hearing'?'Listening to you…':'Listening…';
 function cameraDown(e){drag.current={x:e.clientX,y:e.clientY,moved:false};e.currentTarget.setPointerCapture?.(e.pointerId);}
 function cameraMove(e){const d=drag.current;if(!d)return;const x=e.clientX-d.x,y=e.clientY-d.y;if(Math.abs(x)+Math.abs(y)>8)d.moved=true;if(d.moved&&camera.current){camera.current.dataset.dragging='true';camera.current.style.transform=expanded?`translateY(${Math.max(0,y)}px)`:`translate(${x}px, ${y}px)`;}}
 function cameraUp(e){const d=drag.current;if(!d)return;drag.current=null;if(camera.current){camera.current.style.transform='';delete camera.current.dataset.dragging;}if(expanded){if(!d.moved||e.clientY-d.y>65)setExpanded(false);return;}if(!d.moved){setExpanded(true);haptic();return;}const x=e.clientX<window.innerWidth/2?'left':'right',y=e.clientY<window.innerHeight/2?'top':'bottom';setCorner(`${y}-${x}`);haptic();}
 function swipeCardMove(e){if(!cardTouch.current||!cardRef.current)return;const dx=e.touches[0].clientX-cardTouch.current.x,dy=e.touches[0].clientY-cardTouch.current.y;if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy))cardRef.current.style.transform=`translate(calc(-50% + ${dx}px), 0)`;else if(dy>12&&Math.abs(dy)>Math.abs(dx)&&cardRef.current.querySelector('.live-card-content')?.scrollTop===0)cardRef.current.style.transform=`translate(-50%, ${dy}px)`;}
 function swipeCardEnd(e){if(!cardTouch.current)return;const dx=e.changedTouches[0].clientX-cardTouch.current.x,dy=e.changedTouches[0].clientY-cardTouch.current.y,dismissible=cardTouch.current.dismissible;cardTouch.current=null;if(cardRef.current)cardRef.current.style.transform='';if(dismissible&&dy>65&&Math.abs(dy)>Math.abs(dx)){setDismissed(v=>[...v,active.key]);haptic();}else if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)){setCardIndex(i=>Math.max(0,Math.min(visible.length-1,i+(dx<0?1:-1))));haptic();}}
 return <div ref={screen} className={`live-screen${closing?' is-closing':''}${expanded?' is-camera-expanded':''}${active?' has-card':''}`} role="dialog" aria-modal="true" aria-label="Live voice coach" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();if(transcriptOpen)setTranscriptOpen(false);else if(expanded)setExpanded(false);else onClose();}if(e.key==='Tab'){const container=transcriptOpen?sheet.current:screen.current;const targets=[...container.querySelectorAll('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(el=>el.offsetParent!==null);if(!targets.length)return;const first=targets[0],last=targets[targets.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}}>
  <div className="live-ambient" aria-hidden="true"/>
  <div className="live-top"><div><span className="live-brand">GYMIQ <b>LIVE</b></span>{status==='live'&&<span className="live-time">{unlimited?'Unlimited Live time':`${Math.floor(timeLeft/60)}:${String(timeLeft%60).padStart(2,'0')} left this month`}</span>}</div><button type="button" className="live-top-close" aria-label="End call" onClick={onClose}><Icon name="close"/></button></div>
  <div ref={camera} className={`live-self-view ${corner}${expanded?' is-expanded':''}${cameraAvailable&&cameraEnabled?' has-video':''}${cameraFacing==='user'?' is-front':''}${poseExercise?' is-pose '+(poseView?.flash?'is-rep':poseView?.status==='tracking'?'is-tracking':'is-waiting'):''}`} onPointerDown={cameraDown} onPointerMove={cameraMove} onPointerUp={cameraUp} onPointerCancel={()=>{drag.current=null;if(camera.current){camera.current.style.transform='';delete camera.current.dataset.dragging;}}}>
   <video ref={videoRef} autoPlay playsInline muted aria-label="Your camera preview" />
   {poseExercise&&cameraEnabled&&<><RepCounter reps={poseView?.reps ?? 0}/><span className="live-rep-overlay" role="status">{poseView?.status==='tracking'?`Tracking · ${poseView.reps} reps`:'Not tracking · move into view'}</span></>}
   {(!cameraAvailable||!cameraEnabled)&&<div className="live-camera-placeholder"><Icon name="camera" off/><span>{cameraSwitching?'Switching camera…':!cameraEnabled?'Camera off':'Camera unavailable'}</span></div>}
   {expanded?<button type="button" className="live-self-action" onClick={()=>setExpanded(false)} aria-label="Minimise camera view">×</button>:<button type="button" className="live-self-expand" onClick={e=>{if(e.detail===0)setExpanded(true);}} aria-label="Expand camera view"/>}
   <button type="button" className="live-camera-flip" aria-label={cameraFacing==='user'?'Switch to rear camera':'Switch to front camera'} title={cameraFacing==='user'?'Switch to rear camera':'Switch to front camera'} disabled={status!=='live'||!cameraAvailable||!cameraEnabled||cameraSwitching} onPointerDown={e=>e.stopPropagation()} onPointerMove={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()} onClick={()=>{haptic();onSwitchCamera?.();}}><Icon name="flip"/></button>
  </div>
  <div className={`live-presence-wrap is-${activity}`}><div className="live-presence" ref={presenceRef} aria-hidden="true"><div className="live-presence-inner"><span>G<span>IQ</span></span></div></div><p className="live-status" role="status">{stateLabel}</p></div>
  {active&&<section ref={cardRef} className="live-card" aria-label="Coach shared content" onTouchStart={e=>{cardTouch.current={x:e.touches[0].clientX,y:e.touches[0].clientY,dismissible:(cardRef.current?.querySelector('.live-card-content')?.scrollTop||0)===0};}} onTouchMove={swipeCardMove} onTouchEnd={swipeCardEnd} onTouchCancel={()=>{cardTouch.current=null;if(cardRef.current)cardRef.current.style.transform='';}}>
   <div className="live-card-head"><span>FROM YOUR COACH</span><button type="button" aria-label="Dismiss card" onClick={()=>setDismissed(v=>[...v,active.key])}><Icon name="close"/></button></div><div className="live-card-content"><strong>{active.title}</strong><p>{active.summary}</p>{active.kind==='proposal'&&<ProposalDetails proposal={active.proposal}/>}{active.kind==='proposal'&&active.proposal.kind==='workout'&&active.proposal.status==='draft'&&<><p>This replaces your entire training programme. Your workout history stays saved.</p><details className="live-workout-review"><summary>Review every workout</summary>{(active.proposal.payload?.generated?.days||[]).map((day,i)=><div key={`${day.label}-${i}`}><strong>{day.label} · {day.name}</strong><ul>{(day.exercises||[]).map((exercise,j)=><li key={`${exercise.exerciseId}-${j}`}>{exercise.name} · {exercise.sets} × {exercise.repMin}–{exercise.repMax}</li>)}</ul></div>)}</details></>}{active.kind==='proposal'&&active.proposal.status==='draft'&&<div className="live-card-actions"><button type="button" className="btn btn-primary" onClick={()=>onApply(active.proposal,false)}>{active.proposal.kind==='workout'?'Replace programme':active.proposal.kind==='log_food'?'Confirm & log':'Confirm change'}</button><button type="button" className="btn btn-secondary" onClick={()=>onApply(active.proposal,true)}>Discard</button></div>}{active.kind==='proposal'&&active.proposal.status!=='draft'&&<small>{active.proposal.status==='applied'?'Applied':'Discarded'}</small>}</div>
   {visible.length>1&&<div className="live-card-pages" aria-label={`Card ${cardIndex+1} of ${visible.length}`}><button type="button" disabled={cardIndex===0} onClick={()=>setCardIndex(i=>i-1)} aria-label="Previous card">‹</button>{visible.map((c,i)=><button type="button" key={c.key} aria-label={`Show card ${i+1}`} aria-current={i===cardIndex?'true':undefined} onClick={()=>setCardIndex(i)}><span/></button>)}<button type="button" disabled={cardIndex>=visible.length-1} onClick={()=>setCardIndex(i=>i+1)} aria-label="Next card">›</button></div>}
  </section>}
  {captions&&caption&&!transcriptOpen&&<p className="live-caption" aria-live="polite">{caption}</p>}
  {error&&<div className="live-error" role="alert">{error.message}</div>}
  <div className="live-bottom"><MovementTracking cameraEnabled={cameraEnabled} cameraAvailable={cameraAvailable} exercise={poseExercise} view={poseView} onChange={value=>{onPoseExercise?.(value);if(value)setExpanded(true);}} sound={poseSound} onSound={onPoseSound} onTestSound={onPoseTestSound}/><div className="live-controls"><Control name="mic" label={micAvailable===false?'Microphone unavailable':muted?'Unmute microphone':'Mute microphone'} active={!muted&&micAvailable!==false} disabled={status!=='live'||micAvailable===false} onClick={onMute}/><Control name="camera" label={cameraEnabled?'Turn camera off':'Turn camera on'} active={cameraEnabled&&cameraAvailable} disabled={cameraSwitching||(!cameraEnabled&&status!=='live')} onClick={onCamera}/><Control name="captions" label={captions?'Hide captions':'Show captions'} active={captions} onClick={()=>setCaptions(v=>!v)}/><Control name="end" label="End call" danger onClick={onClose}/></div><button type="button" className="live-transcript-button" onClick={()=>setTranscriptOpen(true)}><Icon name="transcript"/> View transcript</button></div>
  {transcriptOpen&&<div className="live-sheet-backdrop" onClick={()=>setTranscriptOpen(false)}><section ref={sheet} className="live-sheet" role="dialog" aria-modal="true" aria-label="Call transcript" onClick={e=>e.stopPropagation()} onTouchStart={e=>{sheetTouch.current=e.touches[0].clientY;}} onTouchEnd={e=>{if(sheetTouch.current!=null&&e.changedTouches[0].clientY-sheetTouch.current>80)setTranscriptOpen(false);sheetTouch.current=null;}}><div className="live-sheet-grip"/><div className="live-sheet-header"><div><span className="live-sheet-kicker">THIS CALL</span><h2>Transcript</h2></div><button type="button" aria-label="Close transcript" onClick={()=>setTranscriptOpen(false)}><Icon name="close"/></button></div><div className="live-transcript-list">{transcript.length?transcript.map((turn,i)=><div key={i}><strong>{turn.speaker==='user'?'You':'Coach'}</strong><p>{turn.text}</p></div>):<p>Your conversation will appear here as you speak.</p>}</div><p className="live-sheet-note">Transcript is available during this call.</p></section></div>}
 </div>;
}



