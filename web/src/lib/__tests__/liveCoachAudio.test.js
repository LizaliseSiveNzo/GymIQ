import {describe, expect, it, vi} from 'vitest';
import {livePcmEncoder, openLiveMicrophone, liveMicMessage, microphonePcmFrame, setMicrophoneMuted, scheduleCoachAudio, stopCoachAudio} from '../liveCoachAudio.js';

describe('Live coach microphone', () => {
  it('disables and re-enables all microphone tracks', () => {
    const tracks = [{enabled: true}, {enabled: true}];
    const stream = {getAudioTracks: () => tracks};
    setMicrophoneMuted(stream, true);
    expect(tracks.every(track => !track.enabled)).toBe(true);
    setMicrophoneMuted(stream, false);
    expect(tracks.every(track => track.enabled)).toBe(true);
  });

  it('produces no outgoing microphone frame while muted', () => {
    expect(microphonePcmFrame(new Float32Array([0.5, -0.5]), true)).toBeNull();
  });

  it('converts and clamps audio samples when the microphone is on', () => {
    expect([...microphonePcmFrame(new Float32Array([-2, -0.5, 0, 0.5, 2]), false)])
      .toEqual([-32768, -16384, 0, 16383, 32767]);
  });
});

describe('Live coach playback', () => {
  it('stops playing and queued chunks on interruption before the next reply', () => {
    const sources = new Set();
    const created = [];
    const ctx = {currentTime: 10, createBufferSource: () => {
      const source = {connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn()};
      created.push(source);
      return source;
    }};
    let next = scheduleCoachAudio(ctx, {}, {duration: 2}, sources, 0);
    next = scheduleCoachAudio(ctx, {}, {duration: 1}, sources, next);
    expect(created[0].start).toHaveBeenCalledWith(10);
    expect(created[1].start).toHaveBeenCalledWith(12);
    expect(next).toBe(13);
    stopCoachAudio(sources);
    expect(created[0].stop).toHaveBeenCalledOnce();
    expect(created[1].stop).toHaveBeenCalledOnce();
    expect(sources.size).toBe(0);
    next = scheduleCoachAudio(ctx, {}, {duration: 1}, sources, 0);
    expect(created[2].start).toHaveBeenCalledWith(10);
    expect(next).toBe(11);
  });

  it('forgets finished chunks and disconnects them', () => {
    const source = {connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn()};
    const sources = new Set();
    scheduleCoachAudio({currentTime: 0, createBufferSource: () => source}, {}, {duration: 1}, sources, 0);
    source.onended();
    expect(sources.size).toBe(0);
    expect(source.disconnect).toHaveBeenCalledOnce();
    stopCoachAudio(sources);
    expect(source.stop).not.toHaveBeenCalled();
  });
});

describe('Live microphone compatibility', () => {
  it.each([16000, 44100, 48000, 96000])('keeps 16 kHz timing across callbacks at %i Hz', rate => {
    const encode = livePcmEncoder(rate);
    let count = 0;
    for (let i=0; i<rate; i+=4096) {
      const frame = encode(new Float32Array(Math.min(4096, rate-i)).fill(-0.5), false);
      expect(frame.every(sample => sample === -16384)).toBe(true);
      count += frame.length;
    }
    expect(count).toBe(16000);
  });

  it('discards partial samples when muted', () => {
    const encode = livePcmEncoder(48000);
    expect(encode([1,1],false)).toBeNull();
    expect(encode([1,1],true)).toBeNull();
    expect([...encode([0,0,0],false)]).toEqual([0]);
  });

  it('tries device defaults when enhanced capture fails', async () => {
    const getUserMedia = vi.fn().mockRejectedValueOnce({name:'NotReadableError'}).mockResolvedValueOnce('stream');
    expect(await openLiveMicrophone({getUserMedia}, () => true)).toBe('stream');
    expect(getUserMedia.mock.calls[0][0].audio.sampleRate).toBeUndefined();
    expect(getUserMedia).toHaveBeenLastCalledWith({audio:true});
  });

  it.each([['NotAllowedError',true],['NotFoundError',false],['SecurityError',true]])('does not reprompt on %s or after cancellation', async (name,active) => {
    const getUserMedia = vi.fn().mockRejectedValue({name});
    await expect(openLiveMicrophone({getUserMedia}, () => active)).rejects.toMatchObject({name});
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('separates permission failures from audio setup and hardware issues', () => {
    expect(liveMicMessage('capture',{name:'NotAllowedError'},true)).toMatch(/blocked/);
    expect(liveMicMessage('audio',{name:'NotAllowedError'},true)).toMatch(/Audio setup/);
    for(const name of ['NotReadableError','NotFoundError','AbortError','TypeError']){
      expect(liveMicMessage('capture',{name},true)).not.toMatch(/permission|settings/i);
    }
  });
});
