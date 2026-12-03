import { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, Modality } from '@google/genai';
import { supabase } from '../../lib/supabaseClient.js';
import { getAiConsent } from '../../lib/aiConsent.js';
import {microphonePcmFrame, setMicrophoneMuted, scheduleCoachAudio, stopCoachAudio} from '../../lib/liveCoachAudio.js';
import {executeLiveCoachTool} from '../../lib/liveCoachTools.js';
import {acquireLiveCamera, stopCameraStream} from '../../lib/liveCamera.js';
import LiveCoachView from './LiveCoachView.jsx';

const SYSTEM_PROMPT = `You are "Coach GymIQ", the built-in assistant for GymIQ, a South African fitness app that helps people train, eat and progress. You give practical, encouraging, evidence-based help with workouts, nutrition and habit-building. Keep replies short and spoken-friendly: one to four sentences, then ask what they want to do next. When you see the user on camera, watch their form and give simple, safe cues.`;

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

const SESSION_LIMIT_MS = 110000; // audio+video sessions cap at ~2 min without compression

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
  if (p.kind === 'workout') return 'Workout ready to review';
  if (p.kind === 'meal_plan') return 'Daily meal plan ready';
  if (p.kind === 'log_food') return 'Meal ready to log';
  return 'Meal ready to save';
}
function proposalSummary(p) {
  const d = p.payload || {};
  if (p.kind === 'workout') return [d.name || 'Programme',d.generated?.daysPerWeek!=null?`${d.generated.daysPerWeek} training days`:null,d.generated?.sessionMinutes!=null?`${d.generated.sessionMinutes} min/session`:null].filter(Boolean).join(' · ');
  if (p.kind === 'meal_plan') return [d.day||'Meal plan',d.target!=null?`~${Math.round(d.target)} kcal guide`:null,Array.isArray(d.meals)?`${d.meals.length} meals`:null].filter(Boolean).join(' · ');
  return [d.name||'Meal',d.kcal!=null?`${Math.round(d.kcal)} kcal`:null].filter(Boolean).join(' · ');
}

export default function GeminiLiveCoach({ open, onClose }) {
  const [status, setStatus] = useState('idle'); // idle | connecting | live | ended
  const [caption, setCaption] = useState('');
  const [transcript, setTranscript] = useState([]);
  const [notes, setNotes] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [muted, setMuted] = useState(false);
  const [micAvailable, setMicAvailable] = useState(null);
  const [cameraAvailable, setCameraAvailable] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraFacing, setCameraFacing] = useState('user');
  const [cameraSwitching, setCameraSwitching] = useState(false);
  const [activity, setActivity] = useState('listening');
  const [closing, setClosing] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [error, setError] = useState(null);
  const sessionRef = useRef(null);
  const playCtxRef = useRef(null);
  const selfVideoRef = useRef(null);
  const selfStream = useRef(null);
  const micStream = useRef(null);
  const micCtx = useRef(null);
  const cameraTimer = useRef(null);
  const limitTimer = useRef(null);
  const tickRef = useRef(null);
  const masterGain = useRef(null);
  const playbackAnalyser = useRef(null);
  const presenceRef = useRef(null);
  const micMuted = useRef(false);
  const cameraOn = useRef(true);
  const cameraRequest = useRef(null);
  const cameraGeneration = useRef(0);
  const cameraFacingRef = useRef('user');
  const captionSpeaker = useRef(null);
  const cardSequence = useRef(0);
  const toolRequests = useRef(new Map());
  const cancelledTools = useRef(new Set());
  const toolQueue = useRef(Promise.resolve());
  const directActions = useRef(false);
  const micLevel = useRef(0);
  const micLevelAt = useRef(0);
  const thinkingUntil = useRef(0);
  const nextPlayTime = useRef(0);
  const playbackSources = useRef(new Set());
  const started = useRef(false);
  const generation = useRef(0);
  const closeTimer = useRef(null);
  const isClosing = useRef(false);

  function endAll() {
    generation.current++;
    cameraGeneration.current++;
    stopCoachAudio(playbackSources.current);
    try { cameraTimer.current && clearInterval(cameraTimer.current); } catch { /* ignore */ }
    try { limitTimer.current && clearTimeout(limitTimer.current); } catch { /* ignore */ }
    try { tickRef.current && clearInterval(tickRef.current); } catch { /* ignore */ }
    try { micCtx.current?.close(); } catch { /* ignore */ }
    try { playCtxRef.current?.close(); } catch { /* ignore */ }
    try { micStream.current?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    try { stopCameraStream(selfStream.current); } catch { /* ignore */ }
    try { sessionRef.current?.close(); } catch { /* ignore */ }
    nextPlayTime.current = 0;
    cameraTimer.current = null; limitTimer.current = null; tickRef.current = null; micCtx.current = null; micStream.current = null; selfStream.current = null; sessionRef.current = null;
    playCtxRef.current = null; masterGain.current = null; playbackAnalyser.current = null; micLevel.current = 0;
  }

  function close() {
    if(isClosing.current)return;
    isClosing.current=true;endAll();setClosing(true);
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    closeTimer.current=setTimeout(()=>onClose(),reduced?0:220);
  }

  // Start once when opened.
  useEffect(() => {
    if (!open || started.current) return;
    started.current = true;
    setCaption(''); setTranscript([]); setNotes([]); setProposals([]); setError(null); setMuted(false); setMicAvailable(null); setCameraAvailable(false); setCameraEnabled(true); setActivity('listening');setClosing(false);isClosing.current=false;
    micMuted.current=false; cameraOn.current=true; cameraFacingRef.current='user';setCameraFacing('user');setCameraSwitching(false);cameraRequest.current=null;captionSpeaker.current=null;cardSequence.current=0;toolRequests.current=new Map();cancelledTools.current=new Set();toolQueue.current=Promise.resolve();directActions.current=false;
    const current=generation.current;
    run().catch((e) => { if(current!==generation.current)return; console.error('Gemini live failed:', e); endAll(); setError(e); setStatus('ended'); });
    return () => { started.current = false; clearTimeout(closeTimer.current);endAll(); };
  }, [open]);

  async function run() {
    if (!getAiConsent()) throw new Error('AI sharing is turned off. Enable it in Coach settings.');
    const current = generation.current;
    setStatus('connecting');
    const { data, error } = await supabase.functions.invoke('gymiq-live', { body: {offset:new Date().getTimezoneOffset()} });
    if(current!==generation.current || !getAiConsent()) return;
    const msg = (error && ((await error.context?.json?.().catch?.(() => null))?.error || error.message)) || data?.error;
    if (!data?.token) throw new Error(msg || 'The voice coach is unavailable right now.');
    directActions.current=data.capabilities?.account_actions_v2===true;

    const ai = new GoogleGenAI({ httpOptions: { apiVersion: 'v1beta' }, apiKey: data.token });
    const session = await ai.live.connect({
      model: data.model || 'gemini-3.8-live',
      callbacks: {
        onmessage: (m) => { if(current===generation.current)handleMessage(m); },
        onerror: () => { if(current!==generation.current)return; endAll(); setStatus('ended'); setError(new Error('The voice coach connection dropped.')); },
        onclose: () => { if(current!==generation.current)return; endAll(); setStatus('ended'); },
      },
      config: {
        responseModalities: [Modality.AUDIO],
        systemInstruction: { parts: [{ text: data.systemInstruction || SYSTEM_PROMPT }] },
        tools: data.tools || TOOLS,
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      },
    });
    if(current!==generation.current || !getAiConsent()){session.close();return;}
    sessionRef.current = session;
    setStatus('live');
    startMic(session,current);
    startCamera(current);
    limitTimer.current = setTimeout(() => { setStatus('ended'); endAll(); }, SESSION_LIMIT_MS);
    setTimeLeft(Math.round(SESSION_LIMIT_MS / 1000));
    tickRef.current = setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
  }

  function addTranscript(speaker,text) {
    const fragment=String(text||'');if(!fragment)return;
    const sameSpeaker=captionSpeaker.current===speaker;captionSpeaker.current=speaker;
    setCaption(previous=>`${sameSpeaker?previous:''}${fragment}`.slice(-240));
    setTranscript(previous=>{
      const last=previous[previous.length-1];
      if(last?.speaker===speaker)return [...previous.slice(0,-1),{...last,text:(last.text+fragment).slice(-6000)}];
      return [...previous,{speaker,text:fragment}].slice(-100);
    });
  }

  function handleMessage(m) {
    const c = m?.serverContent;
    if (c?.interrupted) { setCaption(''); stopCoachAudio(playbackSources.current); nextPlayTime.current = 0; }
    if (c?.modelTurn?.parts) {
      for (const part of c.modelTurn.parts) {
        if (part.inlineData?.data) playAudio(part.inlineData.data, part.inlineData.mimeType);
      }
    }
    if (c?.inputTranscription?.text) { addTranscript('user',c.inputTranscription.text); thinkingUntil.current=performance.now()+1500; }
    if (c?.outputTranscription?.text) { addTranscript('coach',c.outputTranscription.text); thinkingUntil.current=0; }
    if (m?.toolCallCancellation?.ids) for(const id of m.toolCallCancellation.ids) cancelledTools.current.add(id);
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
    const isActive=()=>current===generation.current&&getAiConsent()&&!cancelledTools.current.has(fc.id);
    if (!isActive()) return;
    if(fc.name==='show_note') {
      const args=parseArgs(fc);const order=++cardSequence.current;setNotes(n=>[...n,{id:fc.id,order,title:String(args.title||''),text:String(args.text||'').slice(0,280)}]);
      sessionRef.current?.sendToolResponse({functionResponses:[{id:fc.id,name:fc.name,response:{ok:true}}]});return;
    }
    const reply=response=>{if(isActive())sessionRef.current?.sendToolResponse({functionResponses:[{id:fc.id,name:fc.name,response}]});};
    try{
      let requestId=fc.id?toolRequests.current.get(fc.id):null;
      if(!requestId){requestId=crypto.randomUUID();if(fc.id)toolRequests.current.set(fc.id,requestId);}
      const result=await executeLiveCoachTool({client:supabase,name:fc.name,args:parseArgs(fc),offset:new Date().getTimezoneOffset(),requestId,directActions:directActions.current,isActive});
      if(result.type==='cancelled')return;
      if(result.type==='error'){setError(new Error(result.message));reply({status:'rejected',error:result.message});return;}
      const {data}=result;
      if(result.type==='account'){
        setError(null);reply(data);
        if(fc.name==='remove_logged_food'&&data?.status==='removed'){
          const order=++cardSequence.current;
          setNotes(n=>[...n,{id:requestId,order,title:'Food removed',text:`${data.entry?.name||'Food'} · ${data.day}${data.message?` · ${data.message}`:''}`}]);
        }
        if(fc.name==='change_workout_targets'&&data?.status==='updated'){
          const order=++cardSequence.current;
          setNotes(n=>[...n,{id:requestId,order,title:'Workout updated',text:`${data.exercise?.name||'Exercise'} · ${data.workout||'Training programme'}`}]);
        }
        return;
      }
      const {status}=data,applyError=result.applyError;
      const order=++cardSequence.current;
      setProposals(p=>[...p.filter(item=>item.id!==data.id),{id:data.id,kind:data.kind,payload:data.payload,status,order}]);
      if(applyError){setError(new Error(applyError));reply({status:'draft_not_applied',kind:data.kind,error:applyError});}
      else {setError(null);reply({status:status==='draft'?'draft_prepared_not_applied':status,kind:data.kind,details:data.payload});}
    }catch{
      if(!isActive())return;
      const message='Could not reach your coach tools. Please try again.';setError(new Error(message));reply({status:'rejected',error:message});
    }
  }

  async function applyProposal(p, discard) {
    const { error } = await supabase.rpc('apply_coach_action', { p_id: p.id, p_discard: discard });
    if (error) { setError(new Error(error.message)); return; }
    setProposals((list) => list.map((x) => x.id === p.id ? { ...x, status: discard ? 'discarded' : 'applied' } : x));
  }

  function startMic(session,current) {
    (async () => {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if(current!==generation.current || !getAiConsent()){stream.getTracks().forEach(t=>t.stop());return;}
      micStream.current = stream;
      setMicAvailable(true);
      setMicrophoneMuted(stream,micMuted.current);
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx({ sampleRate: 16000 });
      micCtx.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const sink = ctx.createGain(); sink.gain.value = 0; // prevent echo
      processor.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0);
        let energy=0;for(let i=0;i<input.length;i++)energy+=input[i]*input[i];
        micLevel.current=micMuted.current?0:Math.sqrt(energy/input.length);micLevelAt.current=performance.now();
        const int16=microphonePcmFrame(input,micMuted.current);if(!int16)return;
        try { session.sendRealtimeInput({ audio: { data: toBase64(int16.buffer), mimeType: 'audio/pcm;rate=16000' } }); } catch { /* ignore */ }
      };
      source.connect(processor); processor.connect(sink); sink.connect(ctx.destination);
    })().catch(() => { if(current===generation.current){setMicAvailable(false);setError(new Error('Microphone unavailable. Check your browser permissions and start a new call.'));} });
  }

  async function startCamera(current, facing=cameraFacingRef.current, switching=false) {
    if(cameraRequest.current!==null||(!switching&&selfStream.current))return;
    const request=++cameraGeneration.current;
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
        if(switching)setError(new Error('Could not switch cameras. Turn the camera on to try again.'));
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
      cameraTimer.current=setInterval(()=>{
        if(!sessionRef.current||!cameraOn.current)return;
        try {
          canvas.width=video.videoWidth||640;canvas.height=video.videoHeight||480;
          canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
          const b64=canvas.toDataURL('image/jpeg',0.7).split(',')[1];
          sessionRef.current.sendRealtimeInput({video:{data:b64,mimeType:'image/jpeg'}});
        } catch { /* ignore */ }
      },1000);
    } catch {
      if(isCurrent()){
        stopCameraStream(selfStream.current);selfStream.current=null;
        cameraOn.current=false;setCameraAvailable(false);setCameraEnabled(false);
        if(switching)setError(new Error('Could not switch cameras. Turn the camera on to try again.'));
      }
    } finally {
      if(cameraRequest.current===request){cameraRequest.current=null;if(isCurrent())setCameraSwitching(false);}
    }
  }

  function playAudio(b64, mimeType) {
    try {
      const rate = parseInt((/rate=(\d+)/.exec(mimeType || '') || [])[1] || '24000', 10) || 24000;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!playCtxRef.current) playCtxRef.current = new Ctx({ sampleRate: rate });
      const ctx = playCtxRef.current;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch { /* ignore */ } }
      const buffer = fromBase64(b64);
      const int16 = new Int16Array(buffer);
      const audioBuffer = ctx.createBuffer(1, int16.length, rate);
      const channel = audioBuffer.getChannelData(0);
      for (let i = 0; i < int16.length; i++) channel[i] = int16[i] / 32768;
      if (!masterGain.current) { masterGain.current = ctx.createGain(); playbackAnalyser.current=ctx.createAnalyser();playbackAnalyser.current.fftSize=256;masterGain.current.connect(playbackAnalyser.current);playbackAnalyser.current.connect(ctx.destination); }
      nextPlayTime.current = scheduleCoachAudio(ctx, masterGain.current, audioBuffer, playbackSources.current, nextPlayTime.current);
    } catch { /* ignore */ }
  }

  function toggleMute() { const next=!micMuted.current;micMuted.current=next;setMuted(next);setMicrophoneMuted(micStream.current,next); }
  function toggleCamera() { const next=!cameraOn.current;cameraOn.current=next;setCameraEnabled(next);if(selfStream.current)selfStream.current.getVideoTracks().forEach(track=>{track.enabled=next;});else if(next)startCamera(generation.current); }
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

  const cards=[...notes.map(n=>({key:`note-${n.id}`,order:n.order,kind:'note',title:n.title||'Coach note',summary:n.text})),...proposals.map(p=>({key:`proposal-${p.id}`,order:p.order,kind:'proposal',title:proposalLabel(p),summary:proposalSummary(p),proposal:p}))].sort((a,b)=>b.order-a.order);
  return <LiveCoachView status={status} activity={activity} closing={closing} cameraAvailable={cameraAvailable} cameraEnabled={cameraEnabled} cameraFacing={cameraFacing} cameraSwitching={cameraSwitching} micAvailable={micAvailable} muted={muted} caption={caption} transcript={transcript} cards={cards} error={error} timeLeft={timeLeft} videoRef={selfVideoRef} presenceRef={presenceRef} onMute={toggleMute} onCamera={toggleCamera} onSwitchCamera={switchCamera} onClose={close} onApply={applyProposal}/>;
}



