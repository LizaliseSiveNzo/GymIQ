// The page owns workout state. Android receives timestamps only, never workout or account data.
let status = 'unknown';
const listeners = new Set();
const sent = new Map();
let bridge;
export const timerStatus = () => status;
export const subscribeTimers = fn => { listeners.add(fn); return () => listeners.delete(fn); };

function connection() {
  const current = globalThis.window?.GymIQTimers;
  if (!current?.postMessage) return null;
  if (bridge !== current) {
    sent.clear();
    status = 'unknown';
    bridge = current;
    bridge.onmessage = ({ data }) => {
      if (!['visible','blocked','failed'].includes(data)) return;
      status = data;
      if (data === 'failed') sent.clear();
      for (const listener of listeners) listener();
    };
  }
  return bridge;
}
export function hasPhoneTimers() { return !!connection() && status !== 'failed'; }
export function timerSettings() { connection()?.postMessage('settings'); }

function publish(clock) {
  const phone = connection();
  if (!phone) return false;
  const json = JSON.stringify(clock);
  if (sent.get(clock.slot) === json) return hasPhoneTimers();
  try {
    phone.postMessage(json);
    sent.set(clock.slot,json);
    return hasPhoneTimers();
  } catch { return false; }
}

export function syncWorkoutClock(clock, sound = true) {
  if (!clock || clock.paused) return publish({slot:'workout'});
  return publish({
    slot:'workout', since:clock.lastAt-clock.elapsedMs,
    end:clock.restMs>0 ? clock.lastAt+clock.restMs : 0, sound,
  });
}
export function syncToolClock(since=0,end=0) {
  return publish({slot:'tool',since,end});
}
export function clearPhoneTimers() {
  try { connection()?.postMessage(JSON.stringify({slot:'clear'})); } catch {}
  sent.clear();
}
