import {describe, expect, it} from 'vitest';
import {microphonePcmFrame, setMicrophoneMuted} from '../liveCoachAudio.js';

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
