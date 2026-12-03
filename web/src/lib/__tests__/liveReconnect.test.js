import {afterEach, describe, expect, it, vi} from 'vitest';
import {createLiveReconnect,updateLiveResumeHandle} from '../liveReconnect.js';

afterEach(()=>vi.useRealTimers());

describe('Live call reconnection',()=>{
  it('only keeps a resumable checkpoint while the service says it is safe',()=>{
    expect(updateLiveResumeHandle(null,{resumable:true,newHandle:'checkpoint'})).toBe('checkpoint');
    expect(updateLiveResumeHandle('checkpoint',undefined)).toBe('checkpoint');
    expect(updateLiveResumeHandle('checkpoint',{resumable:false})).toBeNull();
  });
  it('retries temporary failures and stops after a successful resume',async()=>{
    vi.useFakeTimers();
    const attempt=vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(true);
    const onFailure=vi.fn();
    const loop=createLiveReconnect({attempt,isActive:()=>true,onFailure});
    loop.start();loop.start();
    await vi.advanceTimersByTimeAsync(500);
    expect(attempt).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(attempt).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10000);
    expect(attempt).toHaveBeenCalledTimes(2);expect(onFailure).not.toHaveBeenCalled();
  });
  it('reports failure after three attempts',async()=>{
    vi.useFakeTimers();
    const attempt=vi.fn().mockResolvedValue(false),onFailure=vi.fn();
    const loop=createLiveReconnect({attempt,isActive:()=>true,onFailure});loop.start();
    await vi.advanceTimersByTimeAsync(4000);
    expect(attempt).toHaveBeenCalledTimes(3);expect(onFailure).toHaveBeenCalledOnce();
  });
  it('does not reconnect after the user ends the call',async()=>{
    vi.useFakeTimers();const attempt=vi.fn();
    const loop=createLiveReconnect({attempt,isActive:()=>true,onFailure:vi.fn()});loop.start();loop.stop();
    await vi.advanceTimersByTimeAsync(10000);expect(attempt).not.toHaveBeenCalled();
  });
});

