import {describe,expect,it,vi} from 'vitest';
import {playRepCue,repTransition} from '../repFeedback.js';

describe('rep tracking feedback',()=>{
 it('signals the bottom and completed top exactly once for each guided rep',()=>{
  expect(repTransition({state:'up',reps:0},{state:'down',reps:0})).toBe('bottom');
  expect(repTransition({state:'down',reps:0},{state:'down',reps:0})).toBeNull();
  expect(repTransition({state:'down',reps:0},{state:'up',reps:1})).toBe('rep');
  expect(repTransition({state:'unarmed',reps:0},{state:'up',reps:0})).toBeNull();
  expect(repTransition({state:'down',reps:2},{state:'up',reps:3})).toBe('rep');
  expect(repTransition({state:'up',reps:3},{state:'down',reps:3})).toBe('bottom');
  expect(repTransition({state:'down',reps:3},{state:'up',reps:4})).toBe('rep');
 });
 it('plays a short audible cue when audio is available and otherwise fails quietly',()=>{
  const osc={frequency:{setValueAtTime:vi.fn()},connect:vi.fn(),start:vi.fn(),stop:vi.fn()};
  const gain={gain:{setValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn()},connect:vi.fn()};
  const context={state:'running',currentTime:5,destination:{},createOscillator:()=>osc,createGain:()=>gain};
  expect(playRepCue(context,'rep')).toBe(true);expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(880,5);expect(osc.stop).toHaveBeenCalledWith(5.25);
  expect(playRepCue({state:'suspended'},'bottom')).toBe(false);expect(playRepCue(null,'rep')).toBe(false);
 });
});
