import {describe,it,expect,vi} from 'vitest';
import {liveChangeOutcome,sendLiveChangeOutcome} from '../liveChangeOutcome.js';
describe('Live Coach change outcomes',()=>{
 it('distinguishes saved, discarded and failed outcomes',()=>{
  expect(liveChangeOutcome('applied')).toContain('saved it successfully');
  expect(liveChangeOutcome('discarded')).toContain('Nothing was changed');
  expect(liveChangeOutcome('failed')).toContain('not confirmed as saved');
  expect(()=>liveChangeOutcome('unknown')).toThrow();
 });
 it('sends an outcome to the active call and signals a disconnected session',()=>{
  const sendRealtimeInput=vi.fn();expect(sendLiveChangeOutcome({sendRealtimeInput},'applied')).toBe(true);
  expect(sendRealtimeInput).toHaveBeenCalledWith({text:liveChangeOutcome('applied')});
  expect(sendLiveChangeOutcome(null,'failed')).toBe(false);
  expect(sendLiveChangeOutcome({sendRealtimeInput:()=>{throw Error('offline');}},'discarded')).toBe(false);
 });
});

