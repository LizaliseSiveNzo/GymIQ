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

// Keep scheduled chunks together so an interrupted reply cannot overlap a new one.
export function scheduleCoachAudio(ctx, output, buffer, sources, nextPlayTime) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(output);
  source.onended = () => {
    sources.delete(source);
    source.disconnect();
  };
  sources.add(source);
  const start = Math.max(ctx.currentTime, nextPlayTime);
  try {
    source.start(start);
  } catch (error) {
    sources.delete(source);
    source.disconnect();
    throw error;
  }
  return start + buffer.duration;
}

export function stopCoachAudio(sources) {
  for (const source of sources) {
    source.onended = null;
    try { source.stop(); } catch { /* Already stopped. */ }
    try { source.disconnect(); } catch { /* Already disconnected. */ }
  }
  sources.clear();
}

