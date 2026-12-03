// Schedule the bell on the audio timeline when the timer starts. This lets it
// play without waiting for a background tab's throttled JavaScript callbacks.
const PARTIALS = [[261.625,.10],[523.25,.25],[627.9,.12],[784.875,.08],[1046.5,.065],[1444.17,.03]];

export function createTimerAlarm(environment=globalThis) {
  let context=null, plan=null, generation=0, nodes=[], suspending=null;
  const now=()=>environment.Date.now();
  function stopNodes() {
    for (const {tone,gain} of nodes) {
      try {tone.onended=null;tone.stop();tone.disconnect();gain.disconnect();} catch { /* Already stopped. */ }
    }
    nodes=[];
  }
  function clearPlan() {
    generation++;plan=null;stopNodes();
  }
  function suspend() {
    if(context?.state!=='running'||suspending)return;
    try {suspending=Promise.resolve(context.suspend()).catch(()=>{}).finally(()=>{suspending=null;});} catch { /* Browser may have closed the audio context. */ }
  }
  function cancel() {
    clearPlan();suspend();
  }
  function schedule(deadline) {
    if (plan?.deadline===deadline) return;
    generation++;stopNodes();
    const request=generation;
    plan={deadline,audioStart:null};
    try {
      if(environment.navigator?.audioSession)environment.navigator.audioSession.type='ambient';
      const Audio=environment.AudioContext||environment.webkitAudioContext;
      if(!Audio)return;
      context ||= new Audio({latencyHint:'interactive'});
      // Call resume immediately from the Start tap so the browser can unlock audio.
      const resumed=suspending?suspending.then(()=>context.resume()):context.state==='running'?Promise.resolve():context.resume();
      void Promise.resolve(resumed).then(()=>{
        if(request!==generation||!plan||context.state!=='running')return;
        const start=context.currentTime+Math.max(0,(deadline-now())/1000);
        plan.audioStart=start;
        for(const offset of [0,.58]) for(const [frequency,amplitude] of PARTIALS){
          const tone=context.createOscillator(),gain=context.createGain();
          tone.type='sine';tone.frequency.value=frequency;
          gain.gain.setValueAtTime(.0001,start+offset);
          gain.gain.exponentialRampToValueAtTime(amplitude,start+offset+.008);
          gain.gain.exponentialRampToValueAtTime(.0001,start+offset+1.12);
          tone.connect(gain);gain.connect(context.destination);
          const entry={tone,gain};nodes.push(entry);
          tone.onended=()=>{try{tone.disconnect();gain.disconnect();}catch{/* Already disconnected. */}nodes=nodes.filter(n=>n!==entry);if(!nodes.length)suspend();};
          tone.start(start+offset);tone.stop(start+offset+1.14);
        }
      }).catch(()=>{});
    } catch { /* Audio may be unavailable or blocked by the browser. */ }
  }
  function complete(deadline) {
    // If audio reached the scheduled start, do not ring again after returning.
    if(plan?.deadline===deadline && plan.audioStart!=null && context?.currentTime>=plan.audioStart-.05)return;
    // A suspended/blocked context cannot catch up with wall time. Try once now.
    clearPlan();schedule(now());
  }
  return {schedule,cancel,complete};
}
