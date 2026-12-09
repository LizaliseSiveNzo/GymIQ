export const GUIDE_REPS=3;

// Signal only observed transitions, including reps after the initial guide.
export function repTransition(previous,current){
 if(!previous||!current)return null;
 if(previous.state==='up'&&current.state==='down')return 'bottom';
 if(current.reps>previous.reps)return 'rep';
 return null;
}

// A short bell with an overtone is easier to hear over gym noise than a sine beep.
export function playRepCue(context,kind){
 if(!context||context.state!=='running')return false;
 try{
  const now=context.currentTime, frequency=kind==='bottom'?660:880;
  for(const [multiple,volume] of [[1,0.22],[2,0.055]]){
   const osc=context.createOscillator(),gain=context.createGain();
   osc.type='sine';osc.frequency.setValueAtTime(frequency*multiple,now);
   gain.gain.setValueAtTime(0.0001,now);gain.gain.exponentialRampToValueAtTime(volume,now+0.008);gain.gain.exponentialRampToValueAtTime(0.0001,now+0.24);
   osc.connect(gain);gain.connect(context.destination);osc.start(now);osc.stop(now+0.25);
  }
  return true;
 }catch{return false;}
}
