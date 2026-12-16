// Paid Gemini 3.8 Live USD per million tokens. Estimates only.
// https://ai.google.dev/gemini-api/docs/pricing#gemini-3.8-live
export const rates={input_text:.75,input_audio:3,input_video:1,output_text:4.5,output_audio:12};
const zeros=()=>Object.fromEntries(Object.keys(rates).map(k=>[k,0]));
export const usd=counts=>Object.keys(rates).reduce((n,k)=>n+counts[k]*rates[k]/1e6,0);
export const compression={triggerTokens:'16000',slidingWindow:{targetTokens:'8000'}};

// Only session-level numbers stay in RAM for the next comparison.
let previous=null,standardFor=null;
export function nextMode(user,standard){standardFor=standard?user:null;}
export function consumeStandard(user){
  const standard=!!user&&user===standardFor;
  standardFor=null;
  return standard;
}
export function beginPilot(mode,user,instruction,tools,now=Date.now()){
  return {mode,user,start:now,activity:now,lastVoice:0,turnOpen:false,voicePending:false,
    pendingTools:0,renewals:0,drops:0,rows:[],lookups:[],counts:zeros(),partial:false,
    instructionChars:instruction.length,toolChars:JSON.stringify(tools).length,waits:[]};
}
export function recordTurn(call,usage,now=Date.now()){
  if(!call)return;
  call.turnOpen=false;
  call.activity=now;
  call.partial ||= !usage||usage.incomplete;
  if(usage)for(const k of Object.keys(rates))call.counts[k]+=usage.counts[k];
  call.rows.push({time:now-call.start,counts:usage?.counts,tools:call.lookups.splice(0),partial:!usage||usage.incomplete});
}
export function finishPilot(call,now=Date.now()){
  const duration=Math.max(0,now-call.start);
  const cost=usd(call.counts);
  const reported=call.rows.filter(r=>r.counts).length;
  const waits=[...call.waits].sort((a,b)=>a-b);
  const midpoint=Math.floor(waits.length/2);
  const delay=waits.length?(waits[midpoint]+waits[waits.length-1-midpoint])/2:null;
  const summary={mode:call.mode,cost,duration,reported,delay,input:call.counts.input_text,
    partial:call.partial||!reported||call.turnOpen||!!call.pendingTools||!!call.lookups.length||call.drops>0};
  const prior=previous?.user===call.user?previous:null;
  if(reported)previous={...summary,user:call.user};
  return {...call,...summary,prior};
}

// Wait for both sides to fall quiet. Never throw out queued playback on a planned handoff.
export function shouldRenew(call,remaining,hasCheckpoint,playing,now=Date.now()){
  return remaining<=2500 || (remaining<=15000&&hasCheckpoint&&!playing&&!call.turnOpen&&
    !call.pendingTools&&!call.voicePending&&now-call.lastVoice>1200);
}
export function hearVoice(call,now=Date.now()){
  if(!call)return;
  call.activity=call.lastVoice=now;
  call.voicePending=true;
}
export function firstAudio(call,queuedMs,now=Date.now()){
  if(!call)return;
  if(call.voicePending&&call.lastVoice&&now-call.lastVoice<30000)
    call.waits.push(Math.max(0,now-call.lastVoice+queuedMs));
  call.voicePending=false;
  call.activity=now;
}
