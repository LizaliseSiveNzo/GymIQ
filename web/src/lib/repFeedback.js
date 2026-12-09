export const GUIDE_REPS=3;

// Announce transitions only, never every frame or a partially observed rep.
export function repTransition(previous,current){
 if(!previous||!current)return null;
 if(previous.state==='up'&&current.state==='down'&&previous.reps<GUIDE_REPS)return 'bottom';
 if(current.reps>previous.reps&&current.reps<=GUIDE_REPS)return 'rep';
 return null;
}

export function playRepCue(context,kind){
 if(!context||context.state!=='running')return false;
 try{
  const now=context.currentTime,osc=context.createOscillator(),gain=context.createGain();
  osc.type='sine';osc.frequency.setValueAtTime(kind==='bottom'?660:880,now);
  gain.gain.setValueAtTime(0.0001,now);gain.gain.exponentialRampToValueAtTime(0.035,now+0.01);gain.gain.exponentialRampToValueAtTime(0.0001,now+0.13);
  osc.connect(gain);gain.connect(context.destination);osc.start(now);osc.stop(now+0.14);
  return true;
 }catch{return false;}
}
