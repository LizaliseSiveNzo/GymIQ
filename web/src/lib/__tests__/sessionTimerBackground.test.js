import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
const harness=vi.hoisted(()=>({effects:[]}));
vi.mock('react',()=>({
  useRef: value => ({current:value}),
  useState: value => [typeof value === 'function' ? value() : value, () => {}],
  useSyncExternalStore: (_, read) => read(),
  useCallback: fn => fn,
  useEffect: fn => harness.effects.push(fn),
}));
import useSessionTimer from '../../hooks/useSessionTimer.js';

describe('workout background lifecycle',()=>{
 let cleanup,timer,restEnd,checkpoint,store;
 beforeEach(()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-03T10:00:00Z'));
  const document=new EventTarget();document.visibilityState='visible';
  vi.stubGlobal('document',document);vi.stubGlobal('window',new EventTarget());
  store=new Map();vi.stubGlobal('localStorage',{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)});
  harness.effects=[];restEnd=vi.fn();checkpoint=vi.fn();
  timer=useSessionTimer({onRestEnd:restEnd,onCheckpoint:checkpoint,getRecovery:()=>({activeIdx:2})});
  cleanup=harness.effects.map(fn=>fn());
  timer.initialize({key:'workout-test',serverSeconds:0,startFresh:true});
 });
 afterEach(()=>{cleanup.forEach(fn=>fn?.());vi.unstubAllGlobals();vi.useRealTimers();});
 it('sends Android absolute elapsed and rest anchors only on transitions, not every tick',()=>{
  const messages=[];
  window.GymIQTimers={postMessage:s=>messages.push(JSON.parse(s))};
  const started=Date.now();
  timer.changeRest(90);
  expect(messages.at(-1)).toEqual({slot:'workout',since:started,end:started+90000,sound:true});
  vi.advanceTimersByTime(17000);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(messages).toHaveLength(1);
  timer.addRest(15);
  expect(messages.at(-1).end).toBe(started+105000);
  timer.pause();
  expect(messages.at(-1)).toEqual({slot:'workout'});
  vi.advanceTimersByTime(5000);
  timer.resume();
  expect(messages.at(-1)).toEqual({slot:'workout',since:started+5000,end:started+110000,sound:true});
  timer.changeRest(0);
  expect(messages.at(-1).end).toBe(0);
  timer.complete();
  expect(messages.at(-1)).toEqual({slot:'workout'});
 });
 const advanceSuspended=ms=>vi.setSystemTime(Date.now()+ms);
 it('updates subscribers without serialising workout drafts on every tick', () => {
  const writes = vi.spyOn(localStorage, 'setItem');
  const listener = vi.fn();
  const unsubscribe = timer.clock.subscribe(listener);
  vi.advanceTimersByTime(60_000);
  expect(listener).toHaveBeenCalledTimes(120);
  expect(timer.clock.read().elapsedMs).toBe(60_000);
  expect(writes).toHaveBeenCalledTimes(4);
  expect(checkpoint).toHaveBeenCalledTimes(4);
  unsubscribe();
  vi.advanceTimersByTime(500);
  expect(listener).toHaveBeenCalledTimes(120);
 });
 it('saves edits and rest changes immediately between checkpoints, and clears on finish', () => {
  const saved = () => JSON.parse(store.get('workout-test'));
  timer.changeRest(2);
  expect(saved().restMs).toBe(2000);
  vi.advanceTimersByTime(500);
  timer.saveRecovery();
  expect(saved()).toMatchObject({elapsedMs:500, restMs:1500, recovery:{activeIdx:2}});
  timer.addRest(1);
  expect(saved().restMs).toBe(2500);
  vi.advanceTimersByTime(2500);
  expect(restEnd).toHaveBeenCalledTimes(1);
  expect(saved().restMs).toBe(0);
  timer.complete();
  vi.advanceTimersByTime(20_000);
  expect(store.has('workout-test')).toBe(false);
  expect(timer.isPaused()).toBe(true);
 });
 it('keeps running on lock/app switch and catches up after suspended ticks',()=>{
  timer.changeRest(90);
  document.visibilityState='hidden';document.dispatchEvent(new Event('visibilitychange'));
  expect(timer.isPaused()).toBe(false);
  advanceSuspended(300000);
  document.visibilityState='visible';document.dispatchEvent(new Event('visibilitychange'));
  expect(timer.getSeconds()).toBe(300);expect(timer.isPaused()).toBe(false);
  expect(restEnd).toHaveBeenCalledTimes(1);
  const saved=JSON.parse(store.get('workout-test'));
  expect(saved).toMatchObject({version:2,paused:false,elapsedMs:300000,restMs:0,recovery:{activeIdx:2}});
  vi.advanceTimersByTime(1000);expect(timer.getSeconds()).toBe(301);expect(restEnd).toHaveBeenCalledTimes(1);
  expect(checkpoint).toHaveBeenLastCalledWith(300);
 });
 it('saves page suspension without pausing, but pauses when navigating out of the workout',()=>{
  advanceSuspended(40000);window.dispatchEvent(new Event('pagehide'));
  expect(timer.isPaused()).toBe(false);expect(timer.getSeconds()).toBe(40);
  advanceSuspended(80000);window.dispatchEvent(new Event('pageshow'));
  expect(timer.getSeconds()).toBe(120);
  cleanup.forEach(fn=>fn?.());cleanup=[];
  expect(JSON.parse(store.get('workout-test'))).toMatchObject({paused:true,elapsedMs:120000});
 });
 it('does not resume a manual pause when returning to the app',()=>{
  advanceSuspended(20000);timer.pause();
  document.visibilityState='hidden';document.dispatchEvent(new Event('visibilitychange'));
  advanceSuspended(600000);
  document.visibilityState='visible';document.dispatchEvent(new Event('visibilitychange'));
  expect(timer.getSeconds()).toBe(20);expect(timer.isPaused()).toBe(true);
  timer.resume();vi.advanceTimersByTime(2000);expect(timer.getSeconds()).toBe(22);
 });
});
