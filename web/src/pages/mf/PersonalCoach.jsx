import PremiumPaywall from '../../components/ui/PremiumPaywall.jsx';
import {useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import CanopyLight from '../../shell/CanopyLight.jsx';
import {dailyScene, proposalScene} from '../../lib/insightScenes.js';
import {sceneStyle} from '../../lib/scenes.js';
import TabShell from '../../shell/TabShell.jsx';
import {useAuth} from '../../context/AuthContext.jsx';
import {supabase} from '../../lib/supabaseClient.js';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import {speechRecognitionClass,startCoachDictation,coachVoices,chooseCoachVoice} from '../../lib/coachVoice.js';
import {createCoachAudio} from '../../lib/coachAudio.js';
import {readView,saveView} from '../../lib/deviceCache.js';
import {getAiConsent,setAiConsent,hasAiConsent,requestAiConsent} from '../../lib/aiConsent.js';
import {coachAccessAfterFailure} from '../../lib/coachAccess.js';
import {reportClientIssue} from '../../lib/clientIssues.js';
import {resolveCoachRequest} from '../../lib/coachRetry.js';
import LiveCoach from '../../components/ui/LiveCoach.jsx';
import CoachCheckIn from '../../components/ui/CoachCheckIn.jsx';
import {useAccess} from '../../context/Membership.js';
import './personalCoach.css';

async function invoke(body){
 const {data,error}=await supabase.functions.invoke('gymiq-coach',{body});
 if(error){let message;try{message=(await error.context.json()).error;}catch{/* network error */}const failure=Error(message||'Could not reach your coach. Please try again.');failure.status=error.context?.status;throw failure;}
 return data;
}
function MealPreview({meal,showName=true}){
 return <div className="coach-meal">{showName?<h4>{meal.slot} · {meal.name}</h4>:<p className="coach-role">{meal.slot}</p>}<p>{Math.round(meal.kcal)} kcal · {Math.round(meal.protein)} g protein · {Math.round(meal.carbs)} g carbs · {Math.round(meal.fat)} g fat</p><ul>{meal.items.map(i=><li key={i.food_id}>{i.grams} g {foods.find(f=>f.id===i.food_id)?.name}</li>)}</ul><p>{meal.preparation}</p></div>;
}
function CoachMark(){
 return <span className="coach-mark" aria-hidden="true">G<b>IQ</b></span>;
}

function Proposal({action,busy,onAction,onAdjust}){
 const {payload:p,kind}=action;
 return <article className="coach-proposal" style={sceneStyle(proposalScene(action))} data-kind={kind}><div className="section-heading"><span className="coach-type">{({workout:"Training programme",meal:"Saved meal",meal_plan:"Meal plan",log_food:"Food diary"})[kind]}</span><h3>{kind==='workout'?p.name:kind==='meal_plan'?'Your custom day':p.name}</h3><span className="badge badge-neutral">{action.status}</span></div>
  {kind==='workout'?<><p>{p.generated.daysPerWeek} training days · {7-p.generated.daysPerWeek} rest days · {p.generated.sessionMinutes} min/session</p><details><summary>Review every workout</summary>{p.generated.days.map(d=><div key={d.label}><h4>{d.label} · {d.name}</h4><ul>{d.exercises.map(e=><li key={e.exerciseId}>{e.name} · {e.sets} × {e.repMin}–{e.repMax} · {e.restSeconds}s rest</li>)}</ul></div>)}</details><p className="subtle">Replaces your active programme. Completed workouts and PRs stay in your history. Session load defaults remain yours to review.</p></>:kind==='meal_plan'?<><p>{p.day} · {Math.round(p.meals.reduce((n,m)=>n+m.kcal,0))} kcal · guide {p.target} kcal</p><details><summary>Review ingredients & portions</summary>{p.meals.map(m=><MealPreview key={m.slot} meal={m}/>)}</details><p className="subtle">Replaces this day’s plan. Meals count as intake only when logged.</p></>:kind==='log_food'?<><MealPreview meal={p} showName={false}/><p className="subtle">Logs this to your food diary for {p.day}.</p></>:<><MealPreview meal={p} showName={false}/><p className="subtle">Saves to your meals in Meal builder. Does not log food.</p></>}
  {action.status==='draft'&&<div className="coach-actions"><button className="btn btn-primary" disabled={busy} onClick={()=>onAction(action,false)}>{kind==='workout'?'Apply programme':kind==='meal_plan'?'Apply daily plan':kind==='log_food'?'Log to diary':'Save meal'}</button><button className="btn btn-secondary" disabled={busy} onClick={()=>onAction(action,true)}>Discard</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={()=>onAdjust(`For the ${kind==='workout'?'programme':kind==='meal_plan'?'plan for '+p.day:'meal'} ${p.name||''}, please change `)}>Ask for changes</button></div>}
  {action.status==='applied'&&<Link className="btn btn-secondary" to={kind==='workout'?'/workout':`/bank?section=${kind==='meal_plan'?'plan':kind==='log_food'?'diary':'builder'}`}>{kind==='workout'?'Open training':'Open Calorie Bank'} ↗</Link>}
 </article>;
}
const gearIcon=<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>;
const micIcon=<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z"/><path d="M19 10v1a7 7 0 0 1-14 0v-1"/><line x1="12" x2="12" y1="19" y2="22"/></svg>;
const liveIcon=<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 10v4m4-8v12m5-15v18m5-13v8m4-6v4"/></svg>;
const soundIcon=<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></svg>;
const sendIcon=<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>;
export default function PersonalCoach(){
 const {profile}=useAuth();
 const location=useLocation();
 const [access,setAccess]=useState(null);
 const [accessAttempt,setAccessAttempt]=useState(0);
 const [turns,setTurns]=useState([]),[proposals,setProposals]=useState([]);
 const [message,setMessage]=useState(()=>{
  const name=location.state?.insightExercise;
  return typeof name==='string' ? `Can you help me with my form for ${name.slice(0,120)}?` : '';
 });
 const [listening,setListening]=useState(false),[readingId,setReadingId]=useState(null);
 const [aiSharing,setAiSharing]=useState(getAiConsent);
 const [voices,setVoices]=useState([]),[voiceUri,setVoiceUri]=useState('');
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[settingsOpen,setSettingsOpen]=useState(false),[voiceOpen,setVoiceOpen]=useState(false);
 const [liveContext,setLiveContext]=useState(null);
 const voice=useRef(null),speech=useRef(null),conversation=useRef(null),request=useRef(null),settingsDialog=useRef(null);
 const requestKey=`gymiq-view-v1:${profile.id}:coach-pending`;
 const cloudAudio=useRef(null),readingVersion=useRef(0);
 const selectedVoice=chooseCoachVoice(voices);
 const {member:membership,premium,checking}=useAccess();
 const isOwner=membership?.kind==='owner';
 const waitingForAccess=checking&&!membership;
 useEffect(()=>{
  try{const saved=JSON.parse(sessionStorage.getItem(requestKey)||'null');if(saved?.id&&saved?.prompt){request.current=saved;setMessage(saved.prompt);}}catch{/* In-memory retry remains available. */}
  return()=>{request.current=null;};
 },[profile.id]);
 useEffect(()=>{
  readingVersion.current++;cloudAudio.current?.stop();cloudAudio.current=null;setReadingId(null);
  try{setVoiceUri(localStorage.getItem(`gymiq_coach_voice_${profile.id}`)??'gemini');}catch{/* Device preference is optional. */}
  const synthesis=globalThis.speechSynthesis,update=()=>setVoices(coachVoices(synthesis));
  update();synthesis?.addEventListener?.('voiceschanged',update);
  return()=>synthesis?.removeEventListener?.('voiceschanged',update);
 },[profile.id]);
 useEffect(()=>{if(settingsOpen&&settingsDialog.current&&!settingsDialog.current.open)settingsDialog.current.showModal();else if(!settingsOpen&&settingsDialog.current?.open)settingsDialog.current.close();},[settingsOpen]);
 useEffect(()=>{if(voiceUri==='gemini')cloudAudio.current ||= createCoachAudio({load:loadSpeech});},[voiceUri,profile.id]);
 useEffect(()=>{const update=()=>{const enabled=getAiConsent();setAiSharing(enabled);if(!enabled){voice.current?.abort();voice.current=null;setListening(false);stopReading();}};window.addEventListener('gymiq-ai-consent-changed',update);window.addEventListener('storage',update);return()=>{window.removeEventListener('gymiq-ai-consent-changed',update);window.removeEventListener('storage',update);};},[]);
 async function refresh(){
  const results=await Promise.all([
   supabase.from('coach_turns').select('id,prompt,reply,status,created_at').eq('user_id',profile.id).order('created_at',{ascending:false}).limit(20),
   supabase.from('coach_actions').select('*').eq('user_id',profile.id).order('created_at',{ascending:false}).limit(30),
  ]);
  if(results.some(r=>r.error))throw Error('Could not load your coach. Please refresh.');
  const [history,actions]=results.map(r=>r.data);
  const turns=history.slice().reverse();
  setTurns(turns);setProposals(actions);
  saveView(profile.id,'coach-turns',{turns,proposals:actions});
 }
 useEffect(()=>{let mounted=true;
  if(waitingForAccess)return;
  const cachedAccess=readView(profile.id,'coach-access'),cachedTurns=readView(profile.id,'coach-turns');
  if(cachedAccess?.data)setAccess(cachedAccess.data);
  if(cachedTurns?.data){setTurns(cachedTurns.data.turns||[]);setProposals(cachedTurns.data.proposals||[]);}
  if(!premium){
   void refresh().catch(()=>{if(mounted)setError('Could not load previous conversations.');});
   return()=>{mounted=false;};
  }
  invoke({action:'status'}).then(result=>{
   if(!mounted)return;
   setAccess(result);saveView(profile.id,'coach-access',result);setError('');
   void refresh().catch(()=>{if(mounted)setError('Could not load your coach history. You can still send a message; please retry when connected.');});
  }).catch(e=>{if(mounted){setAccess(previous=>coachAccessAfterFailure(previous,e.status));setError(e.message);}});
  return()=>{mounted=false;};
 // The signed-in profile is the boundary for all coach data.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[profile.id,accessAttempt,premium,waitingForAccess]);
 useEffect(()=>{
  const stop=()=>{voice.current?.abort();voice.current=null;setListening(false);};
  const hidden=()=>{if(document.hidden){stop();stopReading();}};document.addEventListener('visibilitychange',hidden);
  return()=>{document.removeEventListener('visibilitychange',hidden);voice.current?.abort();readingVersion.current++;cloudAudio.current?.stop();speech.current=null;globalThis.speechSynthesis?.cancel();};
 },[]);
 async function run(key,fn){if(busy)return;setBusy(key);setError('');setNotice('');try{await fn();}catch(e){setError(e.message);}finally{setBusy('');}}
 async function send(event){event.preventDefault();if(busy||!message.trim()||!access?.configured)return;
  if(!await requestAiConsent('chat'))return;
  await run('chat',async()=>{
   voice.current?.abort();voice.current=null;setListening(false);stopReading();
   const prompt=message.trim();
   if(!request.current||request.current.prompt!==prompt)request.current={id:crypto.randomUUID(),prompt};
   try{sessionStorage.setItem(requestKey,JSON.stringify(request.current));}catch{/* In-memory retry remains available. */}
   const outcome=await resolveCoachRequest({request:request.current,readTurn:async id=>{const {data,error}=await supabase.from('coach_turns').select('id,status').eq('user_id',profile.id).eq('id',id).maybeSingle();if(error)throw error;return data;},send:async turn=>invoke({action:'chat',message:turn.prompt,consent:hasAiConsent('chat'),privacy_consent:'chat-v1',request_id:turn.id,offset:new Date().getTimezoneOffset()})});
   if(outcome==='pending')throw Error('Your reply may still be processing. Tap send again to check; this will not create a second request.');
   if(outcome==='failed'){request.current=null;try{sessionStorage.removeItem(requestKey);}catch{}throw Error('That request failed. Tap send again to try a new request.');}
   setMessage('');request.current=null;try{sessionStorage.removeItem(requestKey);}catch{}await refresh();
  });
 }
 async function apply(action,discard){await run(action.id,async()=>{
  const {error}=await supabase.rpc(action.kind==='workout'?'confirm_live_workout':'apply_coach_action',{p_id:action.id,p_discard:discard});
  if(error)throw Error(error.message);
  await refresh();setNotice(discard?'Proposal discarded.':action.kind==='meal'?'Meal saved to Meal builder.':action.kind==='log_food'?'Logged to your food diary.':action.kind==='workout'?'Your new programme is ready in Training.':'Daily plan saved to Calorie Bank.');
 });}
 async function dictate(){
  if(listening){voice.current?.stop();return;}
  if(!await requestAiConsent('dictation'))return;
  stopReading();
  const base=message;
  try{voice.current=startCoachDictation({onText:live=>{setMessage(((base?base+' ':'')+live).slice(0,2000));},onError:setError,onEnd:()=>{setListening(false);voice.current=null;}});setListening(true);}catch(e){setError(e.message);}
 }
 function stopReading(){readingVersion.current++;cloudAudio.current?.stop();speech.current=null;globalThis.speechSynthesis?.cancel();setReadingId(null);}
 async function loadSpeech(turnId,signal){
  if(!hasAiConsent('speech'))throw Error('AI speech has not been approved.');
  const {data,error}=await supabase.functions.invoke('gymiq-speech',{body:{turn_id:turnId,privacy_consent:'speech-v1'},signal});
  if(error)throw Error('Gemini voice is unavailable.');if(data?.error)throw Error(data.detail?`${data.error} — ${data.detail}`:data.error);return data;
 }
 function speakDevice(text,version,id){
  if(readingVersion.current!==version)return;
  if(!globalThis.speechSynthesis||!globalThis.SpeechSynthesisUtterance){setReadingId(null);setError('Audio is unavailable. Please try again online.');return;}
  const utterance=new SpeechSynthesisUtterance(text),chosen=chooseCoachVoice(coachVoices(),voiceUri);
  if(chosen)utterance.voice=chosen;utterance.lang=chosen?.lang||'en-ZA';speech.current=utterance;
  const ended=()=>{if(speech.current===utterance){speech.current=null;setReadingId(null);}};
  utterance.onend=ended;utterance.onerror=ended;setReadingId(id);
  try{globalThis.speechSynthesis.speak(utterance);}catch{ended();setError('Read aloud is unavailable. Please try again.');}
 }
 async function readReply(id,text){
  stopReading();const version=readingVersion.current;
  const fallback=(error)=>{if(readingVersion.current!==version)return;if(error)reportClientIssue(profile.id,'speech_failed');speakDevice(text,version,id);};
  if(premium&&voiceUri==='gemini'&&navigator.onLine){
   if(!await requestAiConsent('speech')||readingVersion.current!==version)return;
   setReadingId(id);
   cloudAudio.current ||= createCoachAudio({load:loadSpeech});
   try{await cloudAudio.current.read(id,error=>{if(readingVersion.current===version){if(error)fallback(error);else setReadingId(null);}});return;}
   catch(error){
    if(readingVersion.current!==version)return;
    if(error.name==='NotAllowedError'){setReadingId(null);setNotice('Audio ready. Tap Read aloud again to play.');return;}
    fallback(error);
   }
  }
  speakDevice(text,version,id);
 }
 useEffect(()=>{const panel=conversation.current;if(panel)panel.scrollTop=panel.scrollHeight;},[turns,busy]);
 function fillPrompt(text){setMessage(text);document.getElementById('coach-message')?.focus();}

 function openLive(context){
  voice.current?.abort();voice.current=null;setListening(false);
  stopReading();setLiveContext(context);setVoiceOpen(true);
 }
 if(!premium)return <TabShell scene={dailyScene('chat')} title="Coach" showTitle showCoachFab={false}>
  {waitingForAccess?<p role="status">Checking your GymIQ access…</p>:<>
   <Link className="coach-adaptive-entry" to="/coach/adaptive">Adaptive Coach <span>Review my training →</span></Link>
   <CoachCheckIn autoOpen={new URLSearchParams(location.search).get('checkin')==='1'}/>
   <PremiumPaywall feature="AI coaching"/>
   {error&&<p role="alert">{error}</p>}
   {turns.length>0&&<details className="mf-card"><summary>Previous conversations</summary>
    {turns.map(turn=><article key={turn.id}><strong>{turn.prompt}</strong>
      {turn.reply&&<><p>{turn.reply}</p>{globalThis.speechSynthesis&&<button className="btn btn-ghost" onClick={()=>readingId===turn.id?stopReading():readReply(turn.id,turn.reply)}>{readingId===turn.id?'Stop reading':'Read aloud'}</button>}</>}
    </article>)}
   </details>}
  </>}
 </TabShell>;
 const activity=listening?'listening':readingId?'reading':busy==='chat'?'thinking':'idle';
 return <TabShell scene={dailyScene('chat')} title="Chat Coach" showKicker={false} showCoachFab={false}
  headerTitle={<h1 className="coach-title">Chat Coach</h1>}
  headerAction={<>
   {premium&&access?.enabled&&<button type="button" className="coach-live-btn" disabled={!!busy} onClick={()=>openLive(null)} aria-label="Start Live Coach">{liveIcon}Live</button>}
   <button type="button" className="coach-settings-btn" onClick={()=>setSettingsOpen(true)} aria-label="Coach settings">{gearIcon}</button>
  </>}><div className="coach-page" data-activity={activity}>
  {!access?<p role="status">Opening your coach…</p>:!access.enabled?<div className="mf-card" role="alert"><p>{access.unavailable?'Could not check coach access. Please check your connection and try again.':'Your personal coach isn’t available for this account.'}</p><button type="button" className="btn btn-secondary" onClick={()=>{setAccess(null);setAccessAttempt(n=>n+1);}}>Try again</button></div>:<>
   {premium&&<Link className="coach-adaptive-entry" to="/coach/adaptive">Adaptive Coach <span>Review my training →</span></Link>}
   {premium&&<CoachCheckIn autoOpen={new URLSearchParams(location.search).get('checkin')==='1'} onTalk={()=>openLive({kind:'checkin'})}/>}
   {readingId&&<button type="button" className="btn btn-secondary coach-stop" onClick={stopReading}>■ Stop reading</button>}
   <div className="coach-workspace">
    <section ref={conversation} className="coach-conversation" aria-label="Coach conversation" aria-busy={busy==='chat'}>
     {!turns.length&&<div className="coach-welcome"><CoachMark/><h2>What are we working on?</h2><p>Meals, training, or your next step.</p><div className="coach-starters">{['Build a meal with my ingredients','Plan workouts for my equipment','Review my training & food logs'].map(text=><button type="button" key={text} onClick={()=>fillPrompt(text)}>{text}<span aria-hidden="true">↗</span></button>)}</div></div>}
     {turns.map(turn=><article className="coach-turn" key={turn.id}>
      <div className="coach-user-message"><span className="coach-visually-hidden">You</span><p className="coach-text">{turn.prompt}</p></div>
      <div className="coach-assistant-message"><div className="coach-assistant-label"><CoachMark/> Coach {turn.created_at&&<time dateTime={turn.created_at}>{new Date(turn.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time>}</div>
       {turn.reply?<><p className="coach-text">{turn.reply}</p>{(globalThis.Audio||globalThis.speechSynthesis)&&<button type="button" className="coach-read" aria-label={readingId===turn.id?'Stop reading reply':'Read reply aloud'} onClick={()=>readingId===turn.id?stopReading():readReply(turn.id,turn.reply)}>{readingId===turn.id?'■ Stop reading':<>{soundIcon} Read aloud</>}</button>}</>:<p className="subtle">{turn.status==='error'?'Couldn’t complete this request. Please try again.':'Preparing your reply…'}</p>}
       {proposals.filter(p=>p.turn_id===turn.id).map(p=><Proposal key={p.id} action={p} busy={!!busy} onAction={apply} onAdjust={fillPrompt}/>)}
      </div>
     </article>)}
     {busy==='chat'&&message.trim()&&<div className="coach-user-message"><p className="coach-text">{message}</p></div>}
     {busy==='chat'&&<div className="coach-thinking" role="status"><CoachMark/> Thinking…</div>}
    </section>
    {error&&<p className="inline-error coach-feedback" role="alert">{error}</p>}{notice&&<p className="coach-notice coach-feedback" role="status">{notice}</p>}
    {listening&&<p className="coach-listening" role="status">Listening… speak now · tap the mic to stop.</p>}
    {!access.configured&&<p className="inline-error coach-feedback">Your coach is unavailable right now.</p>}
    <form className="coach-composer" onSubmit={send}>
     <CanopyLight/>
     {speechRecognitionClass()&&<button type="button" className={`coach-mic ${listening?'is-listening':''}`} disabled={!!busy} onClick={dictate} aria-label={listening?'Stop listening':'Speak your message'}>{micIcon}</button>}
     <label className="coach-visually-hidden" htmlFor="coach-message">Message your coach</label>
     <textarea id="coach-message" maxLength={2000} rows={1} value={message} disabled={!!busy} placeholder="Message your coach" onChange={e=>setMessage(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit();}}}/>
     <button type="submit" className="coach-send" aria-label="Send message" disabled={!!busy||!message.trim()||!access.configured}>{sendIcon}</button>
    </form>
   </div>
   <dialog ref={settingsDialog} className="coach-settings-sheet" aria-label="Coach settings" onCancel={()=>setSettingsOpen(false)}><div className="coach-settings-head"><h2>Coach settings</h2><button type="button" className="btn btn-ghost" onClick={()=>setSettingsOpen(false)} aria-label="Close">✕</button></div><label className="coach-settings-row" htmlFor="coach-voice">Reading voice<select id="coach-voice" value={['','gemini'].includes(voiceUri)||voices.some(v=>v.voiceURI===voiceUri)?voiceUri:'gemini'} onChange={e=>{stopReading();setVoiceUri(e.target.value);try{localStorage.setItem(`gymiq_coach_voice_${profile.id}`,e.target.value);}catch{/* Optional device preference. */}}}><option value="gemini">Gemini (Read aloud)</option><option value="">Device · {selectedVoice?.name||'default'}</option>{voices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>)}</select></label><label className="coach-settings-row" style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer'}}><input type="checkbox" checked={aiSharing} onChange={e=>{const allowed=e.target.checked;setAiConsent(allowed);setAiSharing(allowed);if(!allowed){stopReading();setVoiceOpen(false);}}} />Share with AI assistants (DeepSeek & Gemini)</label>{premium&&<p className="coach-live-allowance">{isOwner?'Unlimited Live time.':'Standard Live allowance: 20 min per calendar month, counted in started minutes.'} Camera starts off.</p>}<Link to="/privacy" className="coach-settings-link">Privacy</Link></dialog>
  </>}
 </div>
 <LiveCoach open={voiceOpen} appContext={liveContext} onClose={() => {
   setVoiceOpen(false);
   void refresh().catch(() => setError('Could not refresh your coach history.'));
 }} />
 </TabShell>;
}


