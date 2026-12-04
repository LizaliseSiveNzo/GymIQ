import {describe, expect, it, vi} from 'vitest';
import {acquireLiveCamera,liveCameraStatus} from '../liveCamera.js';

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

describe('Live camera status',()=>{
  const stream={getVideoTracks:()=>[{readyState:'live',enabled:true}]};
  it('reports off even when a previous frame was sent',()=>{
    expect(liveCameraStatus({enabled:false,stream,connected:true,lastFrameAt:1000,now:1001})).toEqual({status:'off',frames_sent_recently:false});
  });
  it('requires a current live camera, connection and recent frame',()=>{
    const value={enabled:true,stream,connected:true,lastFrameAt:1000,now:2000};
    expect(liveCameraStatus(value)).toMatchObject({status:'on',frames_sent_recently:true});
    expect(liveCameraStatus({...value,lastFrameAt:0}).status).toBe('unavailable');
    expect(liveCameraStatus({...value,connected:false}).status).toBe('unavailable');
    expect(liveCameraStatus({...value,now:6000}).status).toBe('unavailable');
    expect(liveCameraStatus({...value,stream:{getVideoTracks:()=>[{readyState:'ended',enabled:true}]}}).status).toBe('unavailable');
  });
});

