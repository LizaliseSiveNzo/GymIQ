import {afterEach,expect,it,vi} from 'vitest';
import {clearPhoneTimers,hasPhoneTimers,subscribeTimers,syncToolClock,syncWorkoutClock,timerSettings,timerStatus} from '../androidTimers.js';

afterEach(()=>vi.unstubAllGlobals());
it('preserves web audio when the Android timer bridge is missing',()=>{
  vi.stubGlobal('window',{});
  expect(hasPhoneTimers()).toBe(false);
  expect(syncToolClock(0,17000)).toBe(false);
});
it('keeps the tool and session independent, propagates mute and resets on logout',()=>{
  const messages=[];
  const phone={postMessage:s=>messages.push(s)};
  vi.stubGlobal('window',{GymIQTimers:phone});
  syncToolClock(0,17000);
  syncToolClock(0,17000);
  syncWorkoutClock({elapsedMs:1000,lastAt:2500,restMs:2300},false);
  syncToolClock();
  syncToolClock(17001);
  clearPhoneTimers();
  expect(messages.map(s=>JSON.parse(s))).toEqual([
    {slot:'tool',since:0,end:17000},
    {slot:'workout',since:1500,end:4800,sound:false},
    {slot:'tool',since:0,end:0},
    {slot:'tool',since:17001,end:0},
    {slot:'clear'}
  ]);
});
it('offers notification settings if blocked and uses the web fallback on service failure',()=>{
  const phone={postMessage:vi.fn()};
  vi.stubGlobal('window',{GymIQTimers:phone});
  const listener=vi.fn();
  const off=subscribeTimers(listener);
  syncToolClock(0,1600);
  phone.onmessage({data:'blocked'});
  expect(timerStatus()).toBe('blocked');
  timerSettings();
  expect(phone.postMessage).toHaveBeenLastCalledWith('settings');
  phone.onmessage({data:'failed'});
  expect(hasPhoneTimers()).toBe(false);
  expect(listener).toHaveBeenCalledTimes(2);
  off();
});
