import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { clockSnapshot, pauseClock, restoreClock, resumeClock, stepClock } from '../lib/sessionClock.js';

import { syncWorkoutClock } from '../lib/androidTimers.js';

const CHECKPOINT_MS = 15_000;

// Each mounted workout owns one clock. Only the time displays subscribe to
// every tick. SessionPlayer needs to re-render only when pause state changes.
function createClockStore() {
  let clock = restoreClock(null);
  const listeners = new Set();
  return {
    read: () => clock,
    isPaused: () => clock.paused,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(next) {
      clock = next;
      for (const listener of listeners) listener();
    },
  };
}

export default function useSessionTimer(callbacks) {
  const latest = useRef(callbacks);
  latest.current = callbacks;
  const [clock] = useState(createClockStore);
  const paused = useSyncExternalStore(clock.subscribe, clock.isPaused);
  const storageKey = useRef(null);
  const lastSync = useRef(0);
  const [storageError, setStorageError] = useState(false);
  const persist = useCallback(() => {
    if (!storageKey.current) return;
    try {
      const snapshot = clockSnapshot(clock.read(), latest.current.getRecovery?.());
      localStorage.setItem(storageKey.current, JSON.stringify(snapshot));
      setStorageError(false);
    } catch { setStorageError(true); }
  }, [clock]);
  const sync = useCallback(() => {
    if (storageKey.current) latest.current.onCheckpoint?.(Math.floor(clock.read().elapsedMs / 1000));
  }, [clock]);
  const saveClock = useCallback((next) => {
    clock.update(next);
    if (!next.restEnded && storageKey.current) syncWorkoutClock(next,latest.current.soundOn);
    persist();
    if (next.restEnded) latest.current.onRestEnd?.();
  }, [clock, persist]);
  const pause = useCallback(() => {
    saveClock(pauseClock(clock.read(), Date.now()));
    sync();
  }, [clock, saveClock, sync]);
  const resume = useCallback(() => {
    if (document.visibilityState === 'hidden') return;
    saveClock(resumeClock(clock.read(), Date.now()));
  }, [clock, saveClock]);
  const initialize = useCallback(({ key, serverSeconds, startFresh }) => {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* cloud time remains available */ }
    storageKey.current = key;
    const restored = restoreClock(saved, serverSeconds, Date.now());
    clock.update(startFresh && !saved && document.visibilityState !== 'hidden' ? resumeClock(restored, Date.now()) : restored);
    syncWorkoutClock(clock.read(),latest.current.soundOn);
    lastSync.current = restored.elapsedMs;
    // Caller restores the drafts before saving the initial snapshot.
    return [1, 2].includes(saved?.version) ? saved.recovery : null;
  }, [clock]);
  useEffect(() => {
    if (storageKey.current) syncWorkoutClock(clock.read(),callbacks.soundOn);
  },[clock,callbacks.soundOn]);
  const changeRest = useCallback((seconds) => {
    const next = stepClock(clock.read(), Date.now());
    saveClock({ ...next, restMs: Math.max(0, seconds) * 1000, restEnded: false });
  }, [clock, saveClock]);
  const addRest = useCallback((seconds) => {
    const next = stepClock(clock.read(), Date.now());
    saveClock({ ...next, restMs: Math.max(0, next.restMs + seconds * 1000), restEnded: false });
  }, [clock, saveClock]);
  const complete = useCallback(() => {
    const key = storageKey.current;
    syncWorkoutClock(null);
    storageKey.current = null;
    clock.update(pauseClock(clock.read(), Date.now()));
    try { if (key) localStorage.removeItem(key); } catch { /* finished log is authoritative */ }
  }, [clock]);
  useEffect(() => {
    const tick = setInterval(() => {
      if (!storageKey.current || clock.isPaused()) return;
      const next = stepClock(clock.read(), Date.now());
      // savedAt lets restoreClock reconstruct the time between checkpoints.
      const checkpointDue = next.elapsedMs - lastSync.current >= CHECKPOINT_MS;
      if (checkpointDue || next.restEnded) saveClock(next);
      else clock.update(next);
      if (checkpointDue) {
        lastSync.current = next.elapsedMs;
        sync();
      }
    }, 500);
    // Save on backgrounding, but keep the clock running across browser suspension.
    const checkpoint = () => {
      if (!storageKey.current) return;
      saveClock(stepClock(clock.read(), Date.now()));
      sync();
    };
    document.addEventListener('visibilitychange', checkpoint);
    window.addEventListener('pagehide', checkpoint);
    window.addEventListener('pageshow', checkpoint);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', checkpoint);
      window.removeEventListener('pagehide', checkpoint);
      window.removeEventListener('pageshow', checkpoint);
      window.removeEventListener('online', sync);
      // Navigating out of the workout still pauses; backgrounding the app does not.
      pause();
    };
  }, [clock, pause, saveClock, sync]);
  return { clock, paused, storageError, initialize, pause, resume, changeRest, addRest, complete,
    saveRecovery: persist, isPaused: clock.isPaused,
    getSeconds: () => Math.floor(stepClock(clock.read(), Date.now()).elapsedMs / 1000) };
}
