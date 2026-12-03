// Keep microphone muting separate from speaker playback.
export function setMicrophoneMuted(stream, muted) {
  stream?.getAudioTracks().forEach(track => { track.enabled = !muted; });
}

export function microphonePcmFrame(input, muted) {
  if (muted) return null;
  const frame = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const sample = Math.max(-1, Math.min(1, input[i]));
    frame[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return frame;
}
