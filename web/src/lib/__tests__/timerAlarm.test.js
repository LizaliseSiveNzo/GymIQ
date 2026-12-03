import {describe,expect,it,vi} from 'vitest';
import {createTimerAlarm} from '../timerAlarm.js';

function audioEnvironment(){
  let time=100000;
  const tones=[];
  const parameter=()=>({setValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn()});
  const context={state:'running',currentTime:12,destination:{},resume:vi.fn().mockResolvedValue(),suspend:vi.fn().mockResolvedValue(),
    createOscillator:()=>{const tone={frequency:{},connect:vi.fn(),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn()};tones.push(tone);return tone;},
    createGain:()=>({gain:parameter(),connect:vi.fn(),disconnect:vi.fn()})};
  return {environment:{Date:{now:()=>time},navigator:{audioSession:{}},AudioContext:vi.fn(function(){return context;})},context,tones,setTime:value=>{time=value;}};
}
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));

describe('timer alarm',()=>{
  it('schedules both bell strikes in advance, without waiting for a background timer callback',async()=>{
    const e=audioEnvironment(),alarm=createTimerAlarm(e.environment);
    alarm.schedule(190000);await flush();
    expect(e.tones).toHaveLength(12);
    expect(e.tones[0].start).toHaveBeenCalledWith(102);
    expect(e.tones[6].start).toHaveBeenCalledWith(102.58);
    expect(e.environment.navigator.audioSession.type).toBe('ambient');
  });
  it('cancels the scheduled sound and does not recreate it after a cancelled unlock',async()=>{
    const e=audioEnvironment();let resolveResume;
    e.context.state='suspended';e.context.resume.mockImplementation(()=>new Promise(resolve=>{resolveResume=resolve;}));
    const alarm=createTimerAlarm(e.environment);alarm.schedule(190000);alarm.cancel();
    e.context.state='running';resolveResume();await flush();
    expect(e.tones).toHaveLength(0);
  });
  it('does not replay a bell that already started and catches up if the audio clock was suspended',async()=>{
    const e=audioEnvironment(),alarm=createTimerAlarm(e.environment);
    alarm.schedule(110000);await flush();
    e.context.currentTime=22;e.setTime(110000);alarm.complete(110000);await flush();
    expect(e.tones).toHaveLength(12);
    alarm.schedule(120000);await flush();
    e.setTime(120000);alarm.complete(120000);await flush();
    expect(e.tones).toHaveLength(36);
    expect(e.tones[24].start).toHaveBeenCalledWith(22);
  });
});
