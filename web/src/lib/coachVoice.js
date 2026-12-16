// The unified Android app exposes a separate, origin-limited dictation channel.
// Route results to the current composer only. Never submit the transcript here.
function androidVoice(scope){
  return typeof scope.GymIQSpeech?.postMessage==='function'?scope.GymIQSpeech:null;
}
function androidDictation(port,onText,onError,onEnd){
  const id=crypto.randomUUID();
  let finished=false,timer;
  const send=action=>port.postMessage(JSON.stringify({action,id}));
  function finish(error,abort=false){
    if(finished)return;
    finished=true;
    clearTimeout(timer);
    if(port.onmessage===receive)port.onmessage=null;
    if(abort||error)try{send('abort')}catch{/* closed */}
    if(abort)return;
    if(error)onError?.(error);
    onEnd?.();
  }
  function receive(event){
    let result;
    try{result=JSON.parse(event.data)}catch{return}
    if(finished||result?.id!==id)return;
    if(result.code==='partial'||result.code==='end'){
      if(typeof result.text==='string'&&result.text.trim())onText?.(result.text.trim().slice(0,2000));
      if(result.code==='end')finish();
    }else if(result.code==='denied')finish('Allow microphone access in Settings → Apps → GymIQ → Permissions to dictate.');
    else if(result.code==='noSpeech')finish('No speech detected. Tap the microphone to try again.');
    else finish('Android speech recognition is unavailable. You can still type your message.');
  }
  port.onmessage=receive;
  timer=setTimeout(()=>finish('Voice input timed out. Tap the microphone to try again.'),90000);
  try{send('start')}catch{finish(null,true);throw Error('Voice input could not start.')}
  return {
    stop:()=>{if(!finished){clearTimeout(timer);timer=setTimeout(()=>finish(null),2500);send('stop')}},
    abort:()=>finish(null,true)
  };
}
export function speechRecognitionClass(scope=globalThis) {
  return androidVoice(scope) || scope.SpeechRecognition || scope.webkitSpeechRecognition || null;
}
export function coachVoices(synthesis=globalThis.speechSynthesis){
 try{return (synthesis?.getVoices?.()||[]).filter(voice=>/^en(?:[-_]|$)/i.test(voice.lang)).slice().sort((a,b)=>voiceScore(b)-voiceScore(a)||a.name.localeCompare(b.name));}catch{return [];}
}
function voiceScore(voice){
 const microsoft=/microsoft/i.test(voice.name||'');
 return (microsoft?100:0)+(microsoft&&/natural|neural/i.test(voice.name||'')?50:0)+(/^en[-_]ZA$/i.test(voice.lang)?20:0)+(voice.default?1:0);
}
export function chooseCoachVoice(voices,uri=''){
 return voices.find(voice=>voice.voiceURI===uri)||voices.slice().sort((a,b)=>voiceScore(b)-voiceScore(a))[0]||null;
}
export function startCoachDictation({scope=globalThis,onText,onError,onEnd,silenceMs=2500}) {
  const native=androidVoice(scope);
  if(native)return androidDictation(native,onText,onError,onEnd);
  const Recognition=speechRecognitionClass(scope);
  if(!Recognition)throw Error('Voice input is unavailable in this browser. Type your message instead.');
  const recognition=new Recognition();
  recognition.lang='en-ZA';recognition.continuous=true;recognition.interimResults=true;
  try{recognition.maxAlternatives=1;}catch{/* optional — reduces noise on supporting browsers */}
  let finalText='',interim='',silenceTimer=null,finished=false;
  const clearTimer=()=>{if(silenceTimer){clearTimeout(silenceTimer);silenceTimer=null;}};
  const fullText=()=>((finalText+' '+interim).replace(/\s+/g,' ').trim());
  const emit=()=>{onText?.(fullText().slice(0,2000));};
  const finish=()=>{
    if(finished)return;
    finished=true;clearTimer();
    try{recognition.stop();}catch{/* already stopped */}
    // Browsers can stop before returning a final result. Keep the words the
    // user already saw rather than replacing them with a shorter transcript.
    const text=fullText();
    if(text)onText?.(text.slice(0,2000));
    onEnd?.();
  };
  const resetSilence=()=>{clearTimer();silenceTimer=setTimeout(finish,silenceMs);};
  recognition.onresult=event=>{
    if(finished)return;
    interim='';
    for(let i=event.resultIndex;i<event.results.length;i++){
      const r=event.results[i];
      if(r.isFinal)finalText+=' '+(r[0]?.transcript||'');
      else interim+=' '+(r[0]?.transcript||'');
    }
    emit();          // live transcription, like ChatGPT/Claude
    resetSilence();
  };
  recognition.onerror=event=>{
    const e=event.error;
    if(e==='no-speech')return; // Keep the existing silence deadline across restarts.
    if(e==='aborted')return;                                        // aborted; onend handles it
    if(e==='not-allowed'||e==='service-not-allowed')onError?.('Microphone permission was denied. You can type your message.');
    else if(e==='network')onError?.('Voice input lost its connection. You can type your message.');
    else if(e==='audio-capture')onError?.('No microphone was found. You can type your message.');
    else onError?.('Voice input stopped. You can type your message.');
    finish();
  };
  recognition.onend=()=>{if(!finished){try{recognition.start();}catch{finish();}}};
  try{recognition.start();}catch{onError?.('Voice input is unavailable in this browser. Type your message instead.');finished=true;return {stop:()=>{},abort:()=>{}};}
  resetSilence();
  return {stop:()=>finish(),abort:()=>{finished=true;clearTimer();recognition.onresult=null;recognition.onerror=null;recognition.onend=null;try{recognition.abort();}catch{/* ok */}}};
}
