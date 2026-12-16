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

// Keep fractional samples across callbacks so 44.1 kHz and 48 kHz devices
// both deliver exactly one second of PCM per second. Weights are integer
// ticks to avoid drifting at buffer boundaries.
export function livePcmEncoder(sampleRate) {
  const target = 16000;
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new RangeError('Invalid input rate');
  let ticks = 0, sum = 0;
  return (input, muted) => {
    if (muted) {
      ticks = sum = 0;
      return null;
    }
    if (sampleRate === target) return microphonePcmFrame(input, false);
    const samples = new Float32Array(Math.floor((ticks + input.length * target) / sampleRate));
    let n = 0;
    for (const sample of input) {
      let left = target;
      while (left > 0) {
        const part = Math.min(left, sampleRate - ticks);
        sum += sample * part;
        ticks += part;
        left -= part;
        if (ticks === sampleRate) {
          samples[n++] = sum / sampleRate;
          ticks = sum = 0;
        }
      }
    }
    return n ? microphonePcmFrame(samples, false) : null;
  };
}

export async function openLiveMicrophone(devices, active) {
  if (!devices?.getUserMedia) throw new DOMException('No capture API', 'NotSupportedError');
  try {
    return await devices.getUserMedia({ audio: {
      channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true
    } });
  } catch (error) {
    // Don't request access again if the user declined.
    if (!active() || !['NotReadableError', 'NotFoundError', 'OverconstrainedError', 'AbortError'].includes(error.name)) throw error;
    return devices.getUserMedia({audio: true});
  }
}

export function liveMicMessage(stage, error, android) {
  if (stage === 'audio') return 'The microphone opened, but Live Coach couldn’t start call audio. Close GymIQ and try again. (Audio setup)';
  if (stage === 'ended') return 'The microphone disconnected. Check your audio device and start a new call.';
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return android
        ? 'Live Coach was blocked from using the microphone. Check the phone’s Microphone access switch and GymIQ’s microphone permission.'
        : 'Microphone access was blocked. Allow this site to use the microphone, then try again.';
    case 'NotReadableError':
    case 'AbortError':
      return 'Live Coach couldn’t open the microphone. End any other calls or recordings, then try again.';
    case 'OverconstrainedError':
    case 'NotFoundError':
      return 'No usable microphone was found. Disconnect any headset and try the phone’s microphone.';
    case 'NotSupportedError':
      return android ? 'Audio capture is unavailable. Update GymIQ and Android System WebView, then try again.' : 'Live audio is unavailable in this browser. Try a current browser.';
    default:
      return 'Live Coach couldn’t start microphone capture. Close GymIQ and try again. (Mic startup)';
  }
}
