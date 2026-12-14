import {describe,it,expect,beforeEach,afterEach,vi} from 'vitest';
import {signals,readinessGuide,readCheckIn,saveCheckIn,clearCheckIn} from '../dailyReadiness.js';
import {dayKey,addDays} from '../../../../supabase/functions/_shared/workoutWeek.js';

const answers={energy:'Steady',soreness:'None',motivation:'High'};
describe('suggestions from a daily check-in',()=>{
  it('requires all three valid choices',()=>{
    expect(readinessGuide(null)).toBeNull();
    for(const s of signals)expect(readinessGuide({...answers,[s.key]:'other'})).toBeNull();
  });
  it('uses the three existing settings and leaves low motivation alone undecided',()=>{
    expect(readinessGuide(answers).value).toBe('ready');
    expect(readinessGuide({...answers,motivation:'Low'}).value).toBeNull();
    expect(readinessGuide({...answers,energy:'Low'}).value).toBe('tired');
    for(const soreness of ['Mild','Strong'])expect(readinessGuide({...answers,soreness,energy:'Low'}).value).toBe('sore');
  });
  it('never assumes ready from soreness or low energy',()=>{
    for(const energy of signals[0].options)for(const soreness of signals[1].options)for(const motivation of signals[2].options){
      const g=readinessGuide({energy,soreness,motivation});
      if(soreness!=='None'||energy==='Low')expect(['sore','tired']).toContain(g.value);
    }
  });
});
function storage(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),data};
}
describe('device-only check-ins',()=>{
  beforeEach(()=>{
    vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-31T23:58:00'));
    vi.stubGlobal('localStorage',storage());vi.stubGlobal('sessionStorage',storage());
  });
  afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
  it('separates accounts and saves only the three choices',()=>{
    expect(saveCheckIn('a',dayKey(),{...answers,notes:'private'})).toBe(true);
    expect(readCheckIn('b')).toBeNull();
    expect(readCheckIn('a')).toEqual(answers);
    expect(saveCheckIn('',dayKey(),answers)).toBe(false);
  });
  it('updates and clears without disturbing another account',()=>{
    saveCheckIn('a',dayKey(),answers);saveCheckIn('b',dayKey(),answers);
    saveCheckIn('a',dayKey(),{...answers,energy:'Low'});
    expect(readCheckIn('a').energy).toBe('Low');
    expect(clearCheckIn('a')).toBe(true);expect(readCheckIn('a')).toBeNull();
    expect(readCheckIn('b')).toEqual(answers);
  });
  it('resets at local midnight and rejects an old form',()=>{
    const before=dayKey();
    saveCheckIn('a',before,answers);
    vi.advanceTimersByTime(130000);
    expect(dayKey()).toBe(addDays(before,1));
    expect(readCheckIn('a')).toBeNull();
    expect(saveCheckIn('a',before,answers)).toBe(false);
    expect(localStorage.data.size).toBe(0);
  });
  it('respects session-only sign-in and reports blocked storage',()=>{
    localStorage.setItem('gymiq_remember','false');
    expect(saveCheckIn('a',dayKey(),answers)).toBe(true);
    expect(sessionStorage.data.size).toBe(1);
    expect(localStorage.data.size).toBe(1);
    sessionStorage.setItem=()=>{throw Error('blocked');};
    expect(saveCheckIn('b',dayKey(),answers)).toBe(false);
  });
});
