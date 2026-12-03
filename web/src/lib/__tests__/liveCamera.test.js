import {describe, expect, it, vi} from 'vitest';
import {acquireLiveCamera} from '../liveCamera.js';

function camera(facing) {
  const track={stop:vi.fn(),getSettings:()=>({facingMode:facing})};
  return {track,stream:{getTracks:()=>[track],getVideoTracks:()=>[track]}};
}

describe('Live coach camera switching', () => {
  it('releases the front camera before opening the rear camera', async () => {
    const front=camera('user'),rear=camera('environment');
    const mediaDevices={getUserMedia:vi.fn(async constraints=>{
      expect(front.track.stop).toHaveBeenCalledOnce();
      expect(constraints.video.facingMode).toEqual({exact:'environment'});
      return rear.stream;
    })};
    const result=await acquireLiveCamera({mediaDevices,facing:'environment',previousFacing:'user',previousStream:front.stream,isCurrent:()=>true});
    expect(result).toEqual({status:'ready',stream:rear.stream,facing:'environment'});
  });

  it('restores the previous camera if the other lens is unavailable', async () => {
    const front=camera('user'),restored=camera('user');
    const mediaDevices={getUserMedia:vi.fn().mockRejectedValueOnce(new Error('No rear lens')).mockResolvedValueOnce(restored.stream)};
    const result=await acquireLiveCamera({mediaDevices,facing:'environment',previousFacing:'user',previousStream:front.stream,isCurrent:()=>true});
    expect(front.track.stop).toHaveBeenCalledOnce();
    expect(result).toEqual({status:'restored',stream:restored.stream,facing:'user'});
  });

  it('stops a camera that opens after the call has closed', async () => {
    const rear=camera('environment');let finish;
    const mediaDevices={getUserMedia:vi.fn(()=>new Promise(resolve=>{finish=resolve;}))};
    let active=true;
    const pending=acquireLiveCamera({mediaDevices,facing:'environment',isCurrent:()=>active});
    active=false;finish(rear.stream);
    expect(await pending).toEqual({status:'cancelled'});
    expect(rear.track.stop).toHaveBeenCalledOnce();
  });

  it('does not claim to switch when the browser returns the wrong lens', async () => {
    const front=camera('user'),wrong=camera('user'),restored=camera('user');
    const mediaDevices={getUserMedia:vi.fn().mockResolvedValueOnce(wrong.stream).mockResolvedValueOnce(restored.stream)};
    const result=await acquireLiveCamera({mediaDevices,facing:'environment',previousFacing:'user',previousStream:front.stream,isCurrent:()=>true});
    expect(wrong.track.stop).toHaveBeenCalledOnce();
    expect(result.status).toBe('restored');
  });
});

