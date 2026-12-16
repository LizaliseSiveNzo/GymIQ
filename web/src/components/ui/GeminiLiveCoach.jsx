import { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, Modality } from '@google/genai';
import {traceEvent,lookupNote} from '../../lib/callReview.js';
import LiveCallReport from './LiveCallReport.jsx';
import {liveMemory,memoryInstructions} from '../../lib/liveMemory.js';
import {scheduleSnapshot,prepareMove,confirmMove} from '../../lib/liveSchedule.js';
import {focusedTools,routePilotCall,catalogueMatches,recordExcerpt} from '../../lib/liveFocus.js';
import {beginPilot,finishPilot,consumeStandard,recordTurn,compression,hearVoice,firstAudio,shouldRenew} from '../../lib/liveCallStats.js';
import { supabase,storedSession } from '../../lib/supabaseClient.js';
import { getAiConsent,hasAiConsent,requestAiConsent } from '../../lib/aiConsent.js';
import {livePcmEncoder, openLiveMicrophone, liveMicMessage, setMicrophoneMuted, scheduleCoachAudio, stopCoachAudio} from '../../lib/liveCoachAudio.js';
import {executeLiveCoachTool} from '../../lib/liveCoachTools.js';
import {registerLiveCoachView} from '../../lib/liveCoachPresence.js';
import {toolsForLiveContext,isBlockedProgrammeEdit} from '../../lib/liveWorkoutTools.js';
import {acquireLiveCamera, stopCameraStream, liveCameraStatus} from '../../lib/liveCamera.js';
import {createLiveReconnect,updateLiveResumeHandle} from '../../lib/liveReconnect.js';
import {liveUsageCounts} from '../../lib/liveUsage.js';
import {sendLiveChangeOutcome} from '../../lib/liveChangeOutcome.js';
import LiveCoachView, {FloatingLiveCoachView} from './LiveCoachView.jsx';
import useLivePose from '../../hooks/useLivePose.js';
import {playRepCue} from '../../lib/repFeedback.js';

const SYSTEM_PROMPT = `You are "Coach GymIQ", the built-in assistant for GymIQ, a South African fitness app. Speak only English. Give practical, encouraging workout and nutrition help in short, spoken-friendly replies. Call get_live_camera_status before answering whether you can see the user or reviewing form. Only describe what recent frames actually show; if the view is unclear, ask the user to adjust the camera. If movement tracking is active, its rep count is only an estimate and does not establish safe form. Give one or two useful movement cues when visible, without claiming to diagnose injury, guarantee safe form or observe a whole repetition from a still image.`;

const TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'show_note',
        description: "Show a short note card on the user's screen. Use it when the user asks you to write something down, or to show a key point, number or short list they should keep.",
        parameters: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'A few words; empty when none.' },
            text: { type: 'string', description: 'The note itself, up to 280 characters.' },
          },
          required: ['text'],
        },
      },
    ],
  },
];


function toBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function proposalLabel(p) {
  if (p.kind === 'review_change'||p.kind==='session_change') return p.payload?.title || 'Change ready to review';
  if (p.kind === 'workout') return 'Workout ready to review';
  if (p.kind === 'meal_plan') return 'Daily meal plan ready';
  if (p.kind === 'log_food') return 'Meal ready to log';
  return 'Meal ready to save';
}
function proposalSummary(p) {
  const d = p.payload || {};
  if (p.kind === 'review_change'||p.kind==='session_change') return d.details || 'Review this change before confirming.';
  if (p.kind === 'workout') return [d.name || 'Programme',d.generated?.daysPerWeek!=null?`${d.generated.daysPerWeek} training days`:null,d.generated?.sessionMinutes!=null?`${d.generated.sessionMinutes} min/session`:null].filter(Boolean).join(' · ');
  if (p.kind === 'meal_plan') return [d.day||'Meal plan',d.target!=null?`~${Math.round(d.target)} kcal guide`:null,Array.isArray(d.meals)?`${d.meals.length} meals`:null].filter(Boolean).join(' · ');
  return [d.name||'Meal',d.kcal!=null?`${Math.round(d.kcal)} kcal`:null].filter(Boolean).join(' · ');
}

export default function GeminiLiveCoach({ open, onClose, appContext }) {
  useEffect(()=>{if(open)return registerLiveCoachView();},[open]);
  const [status, setStatus] = useState('idle'); // idle | connecting | live | ended
  const [caption, setCaption] = useState('');
  const [transcript, setTranscript] = useState([]);
  const [notes, setNotes] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [muted, setMuted] = useState(false);
  const [micAvailable, setMicAvailable] = useState(null);
  const [cameraAvailable, setCameraAvailable] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraFacing, setCameraFacing] = useState('user');
  const [cameraSwitching, setCameraSwitching] = useState(false);
  const [activity, setActivity] = useState('listening');
  const [closing, setClosing] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [unlimited, setUnlimited] = useState(false);
  const [error, setError] = useState(null);
  const sessionRef = useRef(null);
  const playCtxRef = useRef(null);
  const selfVideoRef = useRef(null);
  const [poseExercise,setPoseExercise] = useState('');
  useEffect(() => { if (!cameraEnabled) setPoseExercise(''); }, [cameraEnabled]);
  const [poseSound,setPoseSound] = useState(true);
  const poseSoundRef=useRef(true),repFlashTimer=useRef(null);
  const [repFlash,setRepFlash]=useState(false);
  async function unlockPoseAudio(test=false){
    try {
      const Ctx=window.AudioContext||window.webkitAudioContext;
      if(!Ctx)return;
      if(!playCtxRef.current||playCtxRef.current.state==='closed')playCtxRef.current=new Ctx();
      const context=playCtxRef.current;
      if(context.state==='suspended')await context.resume();
      if(test)playRepCue(context,'rep');
    }catch{/* The visual indicator remains available. */}
  }
  function selectPoseExercise(value) {
    if (value && poseSoundRef.current) void unlockPoseAudio();
    clearTimeout(repFlashTimer.current);
    setRepFlash(false);
    setPoseExercise(value);
  }
  function changePoseSound(enabled){poseSoundRef.current=enabled;setPoseSound(enabled);if(enabled)void unlockPoseAudio(true);}
  const pose = useLivePose(selfVideoRef,open && cameraEnabled && cameraAvailable && !cameraSwitching,poseExercise,kind=>{
    if(kind==='rep'){
      setRepFlash(true);clearTimeout(repFlashTimer.current);
      repFlashTimer.current=setTimeout(()=>setRepFlash(false),520);
    }
    if(poseSoundRef.current)playRepCue(playCtxRef.current,kind);
  });
  const selfStream = useRef(null);
  const micStream = useRef(null);
  const [audioPaused, setAudioPaused] = useState(false);
  const cameraTimer = useRef(null);
  const limitTimer = useRef(null);
  const tickRef = useRef(null);
  const masterGain = useRef(null);
  const playbackAnalyser = useRef(null);
  const presenceRef = useRef(null);
  const micMuted = useRef(false);
  const cameraOn = useRef(false);
  const cameraRequest = useRef(null);
  const cameraGeneration = useRef(0);
  const cameraLastFrame = useRef(0);
  const cameraFacingRef = useRef('user');
  const captionSpeaker = useRef(null);
  const cardSequence = useRef(0);
  const toolRequests = useRef(new Map());
  const cancelledTools = useRef(new Set());
  const toolQueue = useRef(Promise.resolve());
  const directActions = useRef(false);
  const contextRef = useRef(appContext);
  contextRef.current = appContext;
  const resumeHandle = useRef(null);
  const socketGeneration = useRef(0);
  const reconnecting = useRef(false);
  const reconnectLoop = useRef(null);
  const pendingReplies = useRef(new Map());
  const pendingOutcomes = useRef([]);
  const liveCredentials = useRef(null);
  const localToolResults = useRef(new Map());
  const sessionReviews = useRef(new Map());
  const applying = useRef(new Set());
  const micLevel = useRef(0);
  const micLevelAt = useRef(0);
  const thinkingUntil = useRef(0);
  const nextPlayTime = useRef(0);
  const playbackSources = useRef(new Set());
  const started = useRef(false);
  const generation = useRef(0);
  const closeTimer = useRef(null);
  const isClosing = useRef(false);

  const memory=useRef(null);
  const stats=useRef(null),standard=useRef(false),account=useRef(null);
  const [report,setReport]=useState(null),[idle,setIdle]=useState(0);

  function endAll() {
    memory.current?.clear();
    memory.current=null;
    if(stats.current){
      if(storedSession()?.user?.id===stats.current.user)setReport(finishPilot(stats.current));
      stats.current=null;
      setIdle(0);
    }
    generation.current++;
    socketGeneration.current++;
    reconnecting.current=false;resumeHandle.current=null;liveCredentials.current=null;pendingReplies.current.clear();pendingOutcomes.current=[];localToolResults.current.clear();sessionReviews.current.clear();
    reconnectLoop.current?.stop();reconnectLoop.current=null;
    cameraGeneration.current++;
    cameraLastFrame.current=0;
    stopCoachAudio(playbackSources.current);
    try { cameraTimer.current && clearInterval(cameraTimer.current); } catch { /* ignore */ }
    try { limitTimer.current && clearTimeout(limitTimer.current); } catch { /* ignore */ }
    try { tickRef.current && clearInterval(tickRef.current); } catch { /* ignore */ }
    if (playCtxRef.current) playCtxRef.current.onstatechange = null;
    setAudioPaused(false);
    try { playCtxRef.current?.close(); } catch { /* ignore */ }
    clearTimeout(repFlashTimer.current);
    try { micStream.current?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    try { stopCameraStream(selfStream.current); } catch { /* ignore */ }
    try { sessionRef.current?.close(); } catch { /* ignore */ }
    nextPlayTime.current = 0;
    cameraTimer.current = null; limitTimer.current = null; tickRef.current = null; micStream.current = null; selfStream.current = null; sessionRef.current = null;
    playCtxRef.current = null; masterGain.current = null; playbackAnalyser.current = null; micLevel.current = 0;
  }

  function close() {
    if(isClosing.current)return;
    if(stats.current){
      endAll();setStatus('ended');return;
    }
    isClosing.current=true;endAll();setClosing(true);
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    closeTimer.current=setTimeout(()=>onClose(),reduced?0:220);
  }

  // Start once when opened.
  useEffect(() => {
    if (!open || started.current) return;
    started.current = true;
    setReport(null);
    setCaption(''); setTranscript([]); setNotes([]); setProposals([]); setError(null); setMuted(false); setMicAvailable(null); setCameraAvailable(false); setCameraEnabled(false);setPoseExercise(''); setActivity('listening');setClosing(false);isClosing.current=false;
    micMuted.current=false; cameraOn.current=false; cameraFacingRef.current='user';setCameraFacing('user');setCameraSwitching(false);cameraRequest.current=null;captionSpeaker.current=null;cardSequence.current=0;toolRequests.current=new Map();cancelledTools.current=new Set();toolQueue.current=Promise.resolve();directActions.current=false;resumeHandle.current=null;liveCredentials.current=null;pendingReplies.current=new Map();localToolResults.current=new Map();reconnecting.current=false;
    const current=generation.current;
    run().catch((e) => { if(current!==generation.current)return; console.error('Gemini live failed:', e); endAll(); setError(e); setStatus('ended'); });
    return () => { started.current = false; clearTimeout(closeTimer.current);endAll(); };
  }, [open]);

  useEffect(()=>{
    if(!open)return;
    const revoke=()=>{if(!getAiConsent()&&started.current){endAll();setStatus('ended');setError(new Error('AI sharing was turned off.'));}};
    window.addEventListener('gymiq-ai-consent-changed',revoke);window.addEventListener('storage',revoke);
    return()=>{window.removeEventListener('gymiq-ai-consent-changed',revoke);window.removeEventListener('storage',revoke);};
  },[open]);

  async function run() {
    const current = generation.current;
    if(!await requestAiConsent('liveAudio')){if(current===generation.current){setStatus('ended');setError(new Error('Live Coach was not started.'));}return;}
    if(current!==generation.current||!hasAiConsent('liveAudio'))return;
    account.current=storedSession()?.user?.id;
    standard.current=consumeStandard(account.current);
    setStatus('connecting');
    if(!await connectLive(current,null))return;
    if(current!==generation.current)return;
    startMic(current);
  }

  async function connectLive(current,handle) {
    let data=handle&&Date.parse(liveCredentials.current?.lease?.expires_at)>Date.now()+5000?liveCredentials.current:null,error=null;
    if(!data){const result=await supabase.functions.invoke('gymiq-live', { body: {live_pilot_version:1,focused_version:1,compare_standard:standard.current,offset:new Date().getTimezoneOffset(),workout_edit_version:1,privacy_consent:'live-audio-v1',review_version:1} });data=result.data;error=result.error;}
    if(current!==generation.current || !getAiConsent()) return false;
    const msg = (error && ((await error.context?.json?.().catch?.(() => null))?.error || error.message)) || data?.error;
    if (!data?.token) throw new Error(msg || 'The voice coach is unavailable right now.');
    if(data.pilot && (!account.current||account.current!==storedSession()?.user?.id||account.current!==data.pilot.account))throw Error('Sign in again to start Live Coach.');
    if(stats.current && stats.current.mode!==data.pilot?.mode)throw Error('Live access changed. Please start a new call.');
    liveCredentials.current=data;
    directActions.current=data.capabilities?.account_actions_v2===true;
    const epoch=++socketGeneration.current;
    const workout=contextRef.current?.kind==='workout';
    const focused=data.pilot?.mode==='focused';
    const available=toolsForLiveContext(data.tools||TOOLS,workout);
    const tools=focused?focusedTools(available):available;
    const viewingDay=contextRef.current?.kind==='nutrition'&&/^\d{4}-\d{2}-\d{2}$/.test(contextRef.current?.day||'')?contextRef.current.day:null;
    const appInstruction=workout?'\nThe user is in an active workout. These session-specific instructions take priority over general programme editing instructions. For questions or requested changes about this workout, first call get_current_workout. Use edit_session_workout to add, replace or change planned sets, reps or rest for one requested exercise in the current session only. Removing an exercise by voice is unavailable; direct the user to workout controls. Use exact session keys from get_current_workout and exact exercise IDs from the supplied library. Ask which exercise when ambiguous, and clarify whether reps refer to a target rather than a completed set. Propose the change for user review, never claim it is applied before they confirm it in the app. Never change completed set records or the rest of the programme. If the user wants a permanent programme change, explain that it can be done after finishing or cancelling this workout.':viewingDay?`\nThe user is viewing the Calorie Bank for ${viewingDay}. Food logging tools log today only. If the viewed day differs from today, clarify the intended day before logging and never claim you logged to another date.`:contextRef.current?.kind==='checkin'?'\nThe user opened you from their weekly check-in. Use the training and nutrition account tools to discuss recorded trends when asked.':'\nThe user may be viewing another area of GymIQ. Food logging tools log today unless the tool explicitly says otherwise.';
    if(focused&&!memory.current){
      const user=account.current;
      memory.current=liveMemory(supabase,user,()=>current===generation.current&&storedSession()?.user?.id===user&&hasAiConsent('liveAudio'));
    }
    const instruction=(data.systemInstruction || SYSTEM_PROMPT)+appInstruction+(focused?memoryInstructions():'');
    const ai = new GoogleGenAI({ httpOptions: { apiVersion: 'v1beta' }, apiKey: data.token });
    const session = await ai.live.connect({
      model: data.model || 'gemini-3.8-live',
      callbacks: {
        onmessage: (m) => { if(current===generation.current&&epoch===socketGeneration.current)handleMessage(m); },
        onerror: () => handleConnectionDrop(current,epoch),
        onclose: () => handleConnectionDrop(current,epoch),
      },
      config: {
        responseModalities: [Modality.AUDIO],
        systemInstruction: { parts: [{ text: instruction }] },
        tools,
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        contextWindowCompression: focused?compression:{slidingWindow:{}},
        sessionResumption: handle?{handle}:{},
      },
    });
    if(current!==generation.current||epoch!==socketGeneration.current||!getAiConsent()){session.close();return false;}
    if(data.pilot&&!stats.current)stats.current=beginPilot(data.pilot.mode,account.current,instruction,tools);
    if(stats.current){
      if(data.pilot?.diagnostics&&!stats.current.trace)stats.current.trace={events:[],size:0,lease:data.lease.lease_id};
      traceEvent(stats.current,'event',`${workout?'In-workout':viewingDay?'Nutrition':'Coach'} · ${handle?'resumed':'connected'} · ${stats.current.mode}`);
    }
    sessionRef.current = session;
    cameraLastFrame.current=0;
    reconnecting.current=false;
    setStatus('live');
    if(data.lease){
      clearTimeout(limitTimer.current); clearInterval(tickRef.current);
      const expiry=Date.parse(data.lease.expires_at), last=!data.lease.unlimited&&data.lease.remaining_seconds<=60;
      setUnlimited(data.lease.unlimited===true);
      const totalEnds=Date.now()+data.lease.remaining_seconds*1000;
      const tick=()=>{
        setTimeLeft(Math.max(0,Math.ceil((totalEnds-Date.now())/1000)));
        const call=stats.current;
        if(!call)return;
        if(storedSession()?.user?.id!==call.user){endAll();setStatus('ended');return;}
        if(playbackSources.current.size||call.pendingTools)call.activity=Date.now();
        const seconds=60-Math.floor((Date.now()-call.activity)/1000);
        if(seconds<=0){endAll();setStatus('ended');setError(new Error('Call ended after a minute of inactivity.'));return;}
        setIdle(seconds<=15?seconds:0);
      };
      tick(); tickRef.current=setInterval(tick,1000);
      const renew=()=>{
        if(current!==generation.current||epoch!==socketGeneration.current)return;
        const call=stats.current;
        if(call&&!shouldRenew(call,expiry-Date.now(),!!resumeHandle.current,playbackSources.current.size>0)){
          limitTimer.current=setTimeout(renew,250);
          return;
        }
        if(call){
          call.renewals++;
          call.voicePending=false;
          if(!resumeHandle.current)call.partial=true;
        }
        if(last){endAll();setStatus('ended');setError(new Error('You have used your Live allowance for this month. It resets on the first day of next month.'));return;}
        const handle=resumeHandle.current, old=sessionRef.current;
        socketGeneration.current++;sessionRef.current=null;liveCredentials.current=null;
        try{old?.close();}catch{/* Already closed. */}
        if(!call){stopCoachAudio(playbackSources.current);nextPlayTime.current=0;}
        setStatus('reconnecting');
        connectLive(current,handle).catch(e=>{if(current===generation.current){endAll();setStatus('ended');setError(e);}});
      };
      limitTimer.current=setTimeout(renew,Math.max(0,expiry-Date.now()-(last?0:data.pilot?.diagnostics?15000:4000)));
    }
    for(const [id,response] of pendingReplies.current){
      if(!cancelledTools.current.has(id)){try{session.sendToolResponse({functionResponses:[response]});pendingReplies.current.delete(id);}catch{/* Keep the reply for another reconnect. */}}
    }
    pendingOutcomes.current=pendingOutcomes.current.filter(outcome=>!sendLiveChangeOutcome(session,outcome));
    return true;
  }

  function handleConnectionDrop(current,epoch) {
    if(current!==generation.current||epoch!==socketGeneration.current)return;
    clearTimeout(limitTimer.current);limitTimer.current=null;
    if(stats.current)stats.current.drops++;
    const oldSession=sessionRef.current;
    socketGeneration.current++;sessionRef.current=null;
    try {oldSession?.close();} catch { /* The connection may already be closed. */ }
    stopCoachAudio(playbackSources.current);nextPlayTime.current=0;
    if(reconnecting.current)return;
    if(!resumeHandle.current){endAll();setStatus('ended');setError(new Error('The connection dropped before the call could be resumed. Start a new call to continue.'));return;}
    reconnecting.current=true;setStatus('reconnecting');setError(null);
    reconnectLoop.current=createLiveReconnect({
      isActive:()=>current===generation.current&&getAiConsent(),
      attempt:()=>connectLive(current,resumeHandle.current),
      onFailure:()=>{endAll();setStatus('ended');setError(new Error('Could not reconnect. Start a new call to continue.'));},
    });
    reconnectLoop.current.start();
  }

  function addTranscript(speaker,text) {
    const fragment=String(text||'');if(!fragment)return;
    traceEvent(stats.current,speaker,fragment);
    const sameSpeaker=captionSpeaker.current===speaker;captionSpeaker.current=speaker;
    setCaption(previous=>`${sameSpeaker?previous:''}${fragment}`.slice(-240));
    setTranscript(previous=>{
      const last=previous[previous.length-1];
      if(last?.speaker===speaker)return [...previous.slice(0,-1),{...last,text:(last.text+fragment).slice(-6000)}];
      return [...previous,{speaker,text:fragment}].slice(-100);
    });
  }

  function handleMessage(m) {
    const call=stats.current;
    if(call){
      const content=m?.serverContent;
      if(content?.inputTranscription?.text||content?.modelTurn||m?.toolCall){
        call.turnOpen=true;
        call.activity=Date.now();
      }
      if(m?.usageMetadata)call.latest=m.usageMetadata;
    }
    if(m?.serverContent?.turnComplete && liveCredentials.current?.lease?.lease_id){
      const usage=liveUsageCounts(m.usageMetadata||call?.latest);
      if(call){
        recordTurn(call,usage);
        traceEvent(call,'event',usage?'Turn · '+usage.counts.input_text+' text in · '+usage.counts.output_text+' text out · '+usage.counts.output_audio+' audio out':'Turn · no usage');
        call.latest=null;
      }
      if(usage)void supabase.functions.invoke('gymiq-live',{body:{action:'usage',lease_id:liveCredentials.current.lease.lease_id,event_id:crypto.randomUUID(),...usage}}).catch(()=>{});
    }
    resumeHandle.current=updateLiveResumeHandle(resumeHandle.current,m?.sessionResumptionUpdate);
    const c = m?.serverContent;
    if (c?.interrupted) { traceEvent(stats.current,'event','Reply interrupted');setCaption(''); stopCoachAudio(playbackSources.current); nextPlayTime.current = 0; }
    if (c?.modelTurn?.parts) {
      for (const part of c.modelTurn.parts) {
        if (part.inlineData?.data) playAudio(part.inlineData.data, part.inlineData.mimeType);
      }
    }
    if (c?.inputTranscription?.text) { addTranscript('user',c.inputTranscription.text); thinkingUntil.current=performance.now()+1500; }
    if (c?.outputTranscription?.text) { addTranscript('coach',c.outputTranscription.text); thinkingUntil.current=0; }
    if (m?.toolCallCancellation?.ids) for(const id of m.toolCallCancellation.ids) {cancelledTools.current.add(id);pendingReplies.current.delete(id);}
    if (m?.toolCall?.functionCalls) for(const fc of m.toolCall.functionCalls){
      const current=generation.current;
      toolQueue.current=toolQueue.current.then(()=>current===generation.current&&!cancelledTools.current.has(fc.id)?handleTool(fc,current):undefined).catch(()=>{});
    }
  }

  function parseArgs(fc) {
    if (fc.args == null) return {};
    if (typeof fc.args === 'string') { try { return JSON.parse(fc.args || '{}'); } catch { return {}; } }
    return fc.args;
  }

  async function handleTool(fc,current) {
    const call=stats.current;
    if(call)call.pendingTools++;
    try{return await processTool(fc,current);}
    finally{if(call)call.pendingTools--;}
  }

  async function processTool(fc,current) {
    const isActive=()=>current===generation.current&&getAiConsent()&&!cancelledTools.current.has(fc.id);
    if (!isActive()) return;
    const focused=stats.current?.mode==='focused';
    const lookupStart=Date.now();
    const original=fc;
    const args=parseArgs(fc)||{};
    const reply=response=>{
      if(!isActive())return;
      if(stats.current){
        const lookup=original.name==='read_records'?'Records · '+args.area:original.name==='search_catalogue'?
          (args.kind==='foods'?'Food search':'Exercise search'):original.name;
        try{traceEvent(stats.current,'lookup',lookupNote(original.name,args,response,Date.now()-lookupStart));}catch{/* Diagnostics must not block a tool reply. */}
        stats.current.lookups.push({name:lookup,chars:JSON.stringify(response??{}).length});
      }
      const payload={id:original.id,name:original.name,response};
      try {if(sessionRef.current){sessionRef.current.sendToolResponse({functionResponses:[payload]});return;}} catch {/* Queue until the session resumes. */}
      if(fc.id)pendingReplies.current.set(fc.id,payload);
    };
    if(focused){
      const cache=memory.current,user=account.current;
      const authorised=()=>isActive()&&hasAiConsent('liveAudio')&&storedSession()?.user?.id===user;
      if(!authorised()||!cache)return;
      if(fc.name==='schedule_workout'){
        try{
          if(contextRef.current?.kind==='workout')throw Error('Finish this workout before changing your schedule.');
          if(fc.id&&localToolResults.current.has(fc.id)){reply(localToolResults.current.get(fc.id));return;}
          const snapshot=await scheduleSnapshot(supabase,user);
          const change=prepareMove(snapshot,args);
          if(!authorised())return;
          const id=crypto.randomUUID(),order=++cardSequence.current;
          sessionReviews.current.set(id,()=>confirmMove(supabase,user,snapshot,args,authorised));
          setProposals(p=>[...p,{id,kind:'session_change',status:'draft',payload:{title:'Review schedule change',details:change.details},order}]);
          const result={status:'awaiting_confirmation',details:change.details};
          if(fc.id)localToolResults.current.set(fc.id,result);
          reply(result);
        }catch(e){reply({error:e.message||'Schedule unavailable.'});}
        return;
      }
      if(fc.name==='read_records'&&['training','nutrition','schedule'].includes(args.area)){
        try{
          const data=await cache.read(args);
          if(authorised())reply(cache.response(fc.name,args,data));
        }catch(e){if(authorised())reply({error:e.message||'Records unavailable.'});}
        return;
      }
      if(fc.name==='search_catalogue'){
        reply(catalogueMatches(liveCredentials.current?.pilot?.library,args));return;
      }
      const route=routePilotCall(fc,args,contextRef.current?.kind==='workout');
      if(!route){reply({error:'Unsupported action.'});return;}
      fc={...fc,...route};
    }
    if(fc.name==='show_note') {
      const args=parseArgs(fc);const order=++cardSequence.current;setNotes(n=>[...n,{id:fc.id,order,title:String(args.title||''),text:String(args.text||'').slice(0,280)}]);
      reply({ok:true});return;
    }
    if(fc.name==='get_live_camera_status'){
      const camera=liveCameraStatus({enabled:cameraOn.current,stream:selfStream.current,connected:!!sessionRef.current,lastFrameAt:cameraLastFrame.current});
      const tracking=pose.current.current;
      const fresh=tracking.status==='tracking' && Date.now()-tracking.observedAt<2000 && camera.status==='on';
      reply({
        ...camera,
        movement_tracking: fresh ? {
          status: 'tracking', exercise: tracking.exercise, estimated_reps: tracking.reps,
          phase: { unarmed: 'waiting for start', up: 'start reached', down: 'turn reached' }[tracking.phase],
          note: 'The user selected this exercise. Count is estimated from visible joints, not a form assessment.',
        } : {
          status: tracking.status === 'off' ? 'off' : 'not_ready',
          note: 'Do not infer movement or form from missing tracking.',
        },
      });
      return;
    }
    if(isBlockedProgrammeEdit(fc.name,contextRef.current?.kind==='workout')){
      reply({status:'rejected',error:'Finish or cancel this workout before changing the programme. For this workout, use edit_session_workout.'});return;
    }
    if(fc.name==='get_current_workout'||fc.name==='edit_session_workout'){
      try{
        if(fc.id&&localToolResults.current.has(fc.id)){reply(localToolResults.current.get(fc.id));return;}
        const context=contextRef.current;
        if(context?.kind!=='workout')throw Error('Open an active workout first.');
        if(fc.name==='edit_session_workout'){
          const review=await context.prepareSessionWorkout(parseArgs(fc),isActive);
          if(!isActive())return;
          const id=crypto.randomUUID(),order=++cardSequence.current;
          sessionReviews.current.set(id,review.apply);
          setProposals(p=>[...p,{id,kind:'session_change',status:'draft',payload:{title:'Review workout change',details:review.details},order}]);
          const result={status:'draft_prepared_not_applied',message:'A workout change is ready for the user to review and confirm.',details:review.details};
          if(fc.id)localToolResults.current.set(fc.id,result);reply(result);return;
        }
        const result=await context.getCurrentWorkout();
        if(!isActive())return;
        if(fc.id)localToolResults.current.set(fc.id,result);
        reply(result);
      }catch(e){if(isActive()){const message=/^(Open |Choose |Wait |Remove |Connect |That |Your |Could not |This |Finish |Use |The |Only |Please |No |An |Cannot )/.test(e?.message||'')?e.message:'Could not update your workout. Please try again.';setError(new Error(message));reply({status:'rejected',error:message});}}
      return;
    }
    try{
      let requestId=fc.id?toolRequests.current.get(fc.id):null;
      if(!requestId){requestId=crypto.randomUUID();if(fc.id)toolRequests.current.set(fc.id,requestId);}
      const execute=()=>executeLiveCoachTool({client:supabase,name:fc.name,args:parseArgs(fc),offset:new Date().getTimezoneOffset(),requestId,directActions:directActions.current,isActive});
      const reusable=focused&&['get_training_data','get_food_diary','get_nutrition_data'].includes(fc.name);
      const result=reusable?await memory.current.cached(fc.name+JSON.stringify(fc.args),execute):await execute();
      if(result.type==='cancelled')return;
      if(result.type==='error'){setError(new Error(result.message));reply({status:'rejected',error:result.message});return;}
      const {data}=result;
      if(result.type==='account'){
        setError(null);
        let output=data;
        if(focused&&original.name==='read_records'){
          if(args.area==='programme'){
            const plan=recordExcerpt(data,{...args,area:'training'}).programme;
            output={planned_only:true,programme:plan};
          }else output=recordExcerpt(data,args);
        }
        reply(reusable?memory.current.response(original.name,args,output):output);
        if(fc.name==='remove_logged_food'&&data?.status==='removed'){
          const order=++cardSequence.current;
          setNotes(n=>[...n,{id:requestId,order,title:'Food removed',text:`${data.entry?.name||'Food'} · ${data.day}${data.message?` · ${data.message}`:''}`}]);
        }
        if(fc.name==='change_workout_targets'&&data?.status==='updated'){
          const order=++cardSequence.current;
          setNotes(n=>[...n,{id:requestId,order,title:'Workout updated',text:`${data.exercise?.name||'Exercise'} · ${data.workout||'Training programme'}`}]);
        }
        if(['add_workout_exercise','replace_workout_exercise','remove_workout_exercise'].includes(fc.name)&&data?.status==='updated'){
          const order=++cardSequence.current;
          const text=fc.name==='replace_workout_exercise'?`${data.previous_exercise||'Exercise'} → ${data.exercise?.name||'replacement'}`:`${data.exercise?.name||'Exercise'} · ${data.workout||'Workout'}`;
          setNotes(n=>[...n,{id:requestId,order,title:fc.name==='add_workout_exercise'?'Exercise added':fc.name==='remove_workout_exercise'?'Exercise removed':'Exercise replaced',text}]);
        }
        if(fc.name==='create_workout_day'&&data?.status==='updated'){
          const order=++cardSequence.current;
          setNotes(n=>[...n,{id:requestId,order,title:'Workout added',text:data.workout||'New workout'}]);
        }
        return;
      }
      const {status}=data,applyError=result.applyError;
      const order=++cardSequence.current;
      setProposals(p=>[...p.filter(item=>item.id!==data.id),{id:data.id,kind:data.kind,payload:data.payload,status,token:data.token,order}]);
      if(applyError){setError(new Error(applyError));reply({status:'draft_not_applied',kind:data.kind,error:applyError});}
      else {setError(null);reply({status:status==='draft'?'draft_prepared_not_applied':status,kind:data.kind,details:focused?proposalSummary(data):data.payload});}
    }catch{
      if(!isActive())return;
      const message='Could not reach your coach tools. Please try again.';setError(new Error(message));reply({status:'rejected',error:message});
    }
  }

  async function applyProposal(p, discard) {
    if(applying.current.has(p.id))return;
    const current=generation.current;
    const report=outcome=>{if(current!==generation.current||!getAiConsent())return;if(!sendLiveChangeOutcome(sessionRef.current,outcome))pendingOutcomes.current.push(outcome);};
    applying.current.add(p.id);setError(null);
    try{
      if(p.kind==='session_change'){
        const apply=sessionReviews.current.get(p.id);if(!discard){if(!apply)throw Error('This review is no longer available. Ask the coach again.');await apply();}
        sessionReviews.current.delete(p.id);
      } else if(p.kind==='review_change'){
        if(!discard){
          const {data,error}=await supabase.functions.invoke('gymiq-coach-tool',{body:{action:'confirm_reviewed_change',token:p.token}});
          let message=data?.error;if(error){try{message=(await error.context?.json?.())?.error||message;}catch{/* fallback */}}
          if(error||message||!['updated','removed'].includes(data?.status))throw Error(message||'This change was not applied. Please ask the coach to prepare it again.');
          window.dispatchEvent(new Event('gymiq-coach-updated'));
        }
      } else {
        const {data,error}=await supabase.rpc('confirm_live_action',{p_id:p.id,p_discard:discard});
        if(error||data?.status!==(discard?'discarded':'applied'))throw Error(error?.message||'This change was not applied. Please try again.');
        if(!discard)window.dispatchEvent(new Event('gymiq-coach-updated'));
      }
      if(!discard)memory.current?.clear();
      setProposals(list=>list.map(x=>x.id===p.id?{...x,status:discard?'discarded':'applied',token:undefined}:x));
      report(discard?'discarded':'applied');
    }catch(e){setError(new Error(e.message||'Could not apply this change.'));report('failed');}
    finally{applying.current.delete(p.id);}
  }

  async function startMic(current) {
    const active = () => current === generation.current && hasAiConsent('liveAudio');
    function fail(stage, error) {
      if (current !== generation.current) return;
      endAll();
      setStatus('ended');
      setMicAvailable(false);
      setError(new Error(liveMicMessage(stage, error, !!window.GymIQDevice)));
    }

    let stage = 'capture';
    try {
      const stream = await openLiveMicrophone(navigator.mediaDevices, active);
      if (!active()) { stream.getTracks().forEach(t => t.stop()); return; }
      micStream.current = stream;
      const track = stream.getAudioTracks()[0];
      if (!track || track.readyState === 'ended') return fail('ended');
      track.addEventListener('ended', () => fail('ended'), {once:true});
      setMicrophoneMuted(stream, micMuted.current);

      // Share a device-rate context with playback. Only the outgoing PCM needs 16 kHz.
      stage = 'audio';
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = playCtxRef.current ??= new Ctx();
      const encode = livePcmEncoder(ctx.sampleRate);
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const sink = ctx.createGain(); sink.gain.value = 0; // prevent echo
      processor.onaudioprocess = (e) => {
        if (!active()) return;
        const input = e.inputBuffer.getChannelData(0);
        let energy=0;for(let i=0;i<input.length;i++)energy+=input[i]*input[i];
        micLevel.current=micMuted.current?0:Math.sqrt(energy/input.length);micLevelAt.current=performance.now();
        if(stats.current&&micLevel.current>.025&&!playbackSources.current.size)hearVoice(stats.current);
        const int16=encode(input,micMuted.current);if(!int16)return;
        try { sessionRef.current?.sendRealtimeInput({ audio: { data: toBase64(int16.buffer), mimeType: 'audio/pcm;rate=16000' } }); } catch { /* socket reconnect is handled separately */ }
      };
      source.connect(processor); processor.connect(sink); sink.connect(ctx.destination);
      ctx.onstatechange = () => {
        if (active()) setAudioPaused(ctx.state !== 'running');
      };
      ctx.onstatechange();
      if (ctx.state === 'suspended') void ctx.resume().catch(() => { /* offer a tap to resume */ });
      setMicAvailable(true);
    } catch (error) {
      fail(stage, error);
    }
  }

  async function startCamera(current, facing=cameraFacingRef.current, switching=false) {
    if(cameraRequest.current!==null||(!switching&&selfStream.current))return;
    const request=++cameraGeneration.current;
    cameraLastFrame.current=0;
    cameraRequest.current=request;
    const isCurrent=()=>current===generation.current&&request===cameraGeneration.current&&getAiConsent();
    const previousStream=selfStream.current;
    const previousFacing=switching?cameraFacingRef.current:undefined;
    if(cameraTimer.current)clearInterval(cameraTimer.current);
    cameraTimer.current=null;selfStream.current=null;
    if(selfVideoRef.current)selfVideoRef.current.srcObject=null;
    setCameraAvailable(false);setCameraSwitching(true);
    try {
      const result=await acquireLiveCamera({mediaDevices:navigator.mediaDevices,facing,previousFacing,previousStream,isCurrent});
      if(!isCurrent()){stopCameraStream(result.stream);return;}
      if(result.status==='cancelled')return;
      if(result.status==='unavailable'){
        cameraOn.current=false;setCameraEnabled(false);
        setError(new Error(switching?'Could not switch cameras. Turn the camera on to try again.':window.GymIQDevice?'Check Camera in Settings → Apps → GymIQ → Permissions, then try again.':'Camera unavailable. Check your browser permissions and try again.'));
        return;
      }
      const {stream}=result;
      selfStream.current=stream;cameraFacingRef.current=result.facing;setCameraFacing(result.facing);
      stream.getVideoTracks().forEach(track=>{track.enabled=cameraOn.current;});
      if(selfVideoRef.current)selfVideoRef.current.srcObject=stream;
      const video=document.createElement('video');
      video.srcObject=stream;video.muted=true;video.playsInline=true;
      await video.play();
      if(!isCurrent()){stopCameraStream(stream);return;}
      setCameraAvailable(true);
      if(result.status==='restored')setError(new Error('The other camera is unavailable. Your previous camera is still on.'));
      const canvas=document.createElement('canvas');
      let failedFrames=0;
      cameraTimer.current=setInterval(()=>{
        if(!sessionRef.current||!cameraOn.current||!hasAiConsent('liveCamera'))return;
        try {
          const track=stream.getVideoTracks()[0];
          if(!track||track.readyState!=='live'||!track.enabled)throw Error('Camera stopped');
          if(!video.videoWidth||!video.videoHeight||video.readyState<2)throw Error('Camera frame not ready');
          canvas.width=video.videoWidth;canvas.height=video.videoHeight;
          canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
          const b64=canvas.toDataURL('image/jpeg',0.7).split(',')[1];
          if(!b64)throw Error('Camera frame unavailable');
          sessionRef.current.sendRealtimeInput({video:{data:b64,mimeType:'image/jpeg'}});
          cameraLastFrame.current=Date.now();failedFrames=0;
        } catch {
          cameraLastFrame.current=0;
          if(++failedFrames>=5&&isCurrent()){
            clearInterval(cameraTimer.current);cameraTimer.current=null;
            stopCameraStream(selfStream.current);selfStream.current=null;
            if(selfVideoRef.current)selfVideoRef.current.srcObject=null;
            cameraOn.current=false;setCameraAvailable(false);setCameraEnabled(false);
            setError(new Error('The camera could not send video. Turn it on again to retry.'));
          }
        }
      },1000);
    } catch {
      if(isCurrent()){
        stopCameraStream(selfStream.current);selfStream.current=null;
        cameraOn.current=false;setCameraAvailable(false);setCameraEnabled(false);
        setError(new Error(switching?'Could not switch cameras. Turn the camera on to try again.':window.GymIQDevice?'Check Camera in Settings → Apps → GymIQ → Permissions, then try again.':'Camera unavailable. Check your browser permissions and try again.'));
      }
    } finally {
      if(cameraRequest.current===request){cameraRequest.current=null;if(isCurrent())setCameraSwitching(false);}
    }
  }

  function playAudio(b64, mimeType) {
    try {
      const rate = parseInt((/rate=(\d+)/.exec(mimeType || '') || [])[1] || '24000', 10) || 24000;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!playCtxRef.current) playCtxRef.current = new Ctx();
      const ctx = playCtxRef.current;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch { /* ignore */ } }
      const buffer = fromBase64(b64);
      const int16 = new Int16Array(buffer);
      const audioBuffer = ctx.createBuffer(1, int16.length, rate);
      const channel = audioBuffer.getChannelData(0);
      for (let i = 0; i < int16.length; i++) channel[i] = int16[i] / 32768;
      if (!masterGain.current) { masterGain.current = ctx.createGain(); playbackAnalyser.current=ctx.createAnalyser();playbackAnalyser.current.fftSize=256;masterGain.current.connect(playbackAnalyser.current);playbackAnalyser.current.connect(ctx.destination); }
      firstAudio(stats.current,Math.max(0,nextPlayTime.current-ctx.currentTime)*1000);
      nextPlayTime.current = scheduleCoachAudio(ctx, masterGain.current, audioBuffer, playbackSources.current, nextPlayTime.current);
    } catch { /* ignore */ }
  }

  function toggleMute() { const next=!micMuted.current;micMuted.current=next;setMuted(next);setMicrophoneMuted(micStream.current,next); }
  async function toggleCamera() {
    const next=!cameraOn.current;
    const current=generation.current;
    if(next&&(!await requestAiConsent('liveCamera')||current!==generation.current||!hasAiConsent('liveAudio')))return;
    cameraOn.current=next;setCameraEnabled(next);setError(null);
    cameraLastFrame.current=0;
    if(next){startCamera(generation.current);return;}
    cameraGeneration.current++;cameraRequest.current=null;
    setPoseExercise('');
    if(cameraTimer.current)clearInterval(cameraTimer.current);cameraTimer.current=null;
    stopCameraStream(selfStream.current);selfStream.current=null;
    if(selfVideoRef.current)selfVideoRef.current.srcObject=null;
    setCameraAvailable(false);setCameraSwitching(false);
  }
  function switchCamera() { if(!cameraOn.current||cameraRequest.current!==null)return;startCamera(generation.current,cameraFacingRef.current==='user'?'environment':'user',true); }

  useEffect(()=>{
    if(!open)return;
    let frame,smoothed=0,lastActivity='listening';
    const samples=new Uint8Array(256);
    const animate=()=>{
      const analyser=playbackAnalyser.current,ctx=playCtxRef.current;
      let output=0;
      if(analyser){analyser.getByteTimeDomainData(samples);for(const sample of samples){const n=(sample-128)/128;output+=n*n;}output=Math.sqrt(output/samples.length);}
      const speaking=!!ctx&&ctx.state==='running'&&nextPlayTime.current>ctx.currentTime;
      const hearing=!micMuted.current&&performance.now()-micLevelAt.current<500&&micLevel.current>.025;
      const next=speaking?'speaking':hearing?'hearing':performance.now()<thinkingUntil.current?'thinking':'listening';
      if(next!==lastActivity){lastActivity=next;setActivity(next);}
      const target=Math.min(1,(speaking?output:hearing?micLevel.current:0)*5);
      smoothed+=(target-smoothed)*.12;presenceRef.current?.style.setProperty('--voice-energy',smoothed.toFixed(3));
      frame=requestAnimationFrame(animate);
    };
    frame=requestAnimationFrame(animate);return()=>cancelAnimationFrame(frame);
  },[open]);

  if (!open) return null;
  if(report&&report.user===storedSession()?.user?.id)return <LiveCallReport report={report} error={error} onClose={onClose}/>;

  const cards=[...notes.map(n=>({key:`note-${n.id}`,order:n.order,kind:'note',title:n.title||'Coach note',summary:n.text})),...proposals.map(p=>({key:`proposal-${p.id}`,order:p.order,kind:'proposal',title:proposalLabel(p),summary:proposalSummary(p),proposal:p}))].sort((a,b)=>b.order-a.order);
  const View=appContext?.kind==='workout'?FloatingLiveCoachView:LiveCoachView;
  return <><View status={status} activity={activity} closing={closing} cameraAvailable={cameraAvailable} cameraEnabled={cameraEnabled} cameraFacing={cameraFacing} cameraSwitching={cameraSwitching} micAvailable={micAvailable} muted={muted} caption={caption} transcript={transcript} cards={cards} error={error} onResumeAudio={audioPaused ? () => void unlockPoseAudio() : null} timeLeft={timeLeft} unlimited={unlimited} videoRef={selfVideoRef} presenceRef={presenceRef} onMute={toggleMute} onCamera={toggleCamera} onSwitchCamera={switchCamera} onClose={close} onApply={applyProposal} poseExercise={poseExercise} poseView={{...pose.view,flash:repFlash && pose.view.reps > 0}} poseSound={poseSound} onPoseSound={changePoseSound} onPoseTestSound={()=>void unlockPoseAudio(true)} onPoseExercise={selectPoseExercise}/>
    {idle>0&&<div className="lcr-idle" role="alert">No activity detected. Ending in {idle}s.
      <button type="button" onClick={()=>{if(stats.current)stats.current.activity=Date.now();setIdle(0);}}>Keep talking</button></div>}
  </>;
}
