import { useEffect, useRef, useState } from 'react';
import { createLiveMovement, paintTrace } from '../lib/liveMovement.js';

const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

async function loadDetector() {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const vision = await FilesetResolver.forVisionTasks('/pose-runtime');
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
    runningMode: 'VIDEO', numPoses: 1,
  });
}

// Keep inference, the displayed set and the coach's latest observation separate.
// Switching lenses invalidates a partial rep but preserves completed reps.
export default function useLivePose(videoRef, enabled, exercise, onRepEvent) {
  const canvas = useRef(null);
  const movement = useRef(null);
  const feedback = useRef(onRepEvent);
  feedback.current = onRepEvent;
  const current = useRef({ status: 'off', reps: 0 });
  const [view, setView] = useState(current.current);
  const [retry, setRetry] = useState(0);
  const [setId, setSetId] = useState(0);
  const active = Boolean(enabled && exercise);

  function publish(status, phase) {
    const tracker = movement.current;
    const previous = current.current;
    const next = {
      status, phase, exercise: tracker?.exercise, reps: tracker?.count() ?? 0,
      observedAt: status === 'tracking' ? Date.now() : null,
    };
    current.current = next;
    // Keep the coach's timestamp fresh without rendering the call on every frame.
    if (['status', 'phase', 'exercise', 'reps'].some(key => previous[key] !== next[key])) setView(next);
  }

  useEffect(() => {
    movement.current = exercise ? createLiveMovement(exercise) : null;
    paintTrace(canvas.current, null);
    // Changing exercises shares the same detector, including its loading/error state.
    const status = current.current.status;
    if (!exercise) publish('off');
    else publish(status === 'error' || status === 'loading' ? status : 'waiting');
  }, [exercise, setId]);

  useEffect(() => {
    if (!active) {
      publish('off');
      return;
    }
    let stopped = false, detector, timeout, lastVideoTime = -1;
    const trace = canvas.current;

    function clear() {
      movement.current?.interrupt();
      paintTrace(trace, null);
    }
    function fail() {
      if (stopped) return;
      clear();
      publish('error');
      detector?.close();
      detector = null;
    }
    function sample() {
      if (stopped) return;
      const now = performance.now();
      const video = videoRef.current;
      const tracker = movement.current;
      if (!tracker || !video || video.readyState < 2 || !video.videoWidth || !video.videoHeight ||
          video.currentTime === lastVideoTime || document.hidden) {
        if (tracker?.expire(now)) {
          paintTrace(trace, null);
          publish('waiting');
        }
        timeout = setTimeout(sample, 125);
        return;
      }
      lastVideoTime = video.currentTime;
      try {
        const landmarks = detector.detectForVideo(video, now).landmarks?.[0];
        const frame = { width: video.videoWidth, height: video.videoHeight };
        const { chains, status, phase, event } = tracker.sample(landmarks, now, frame);
        paintTrace(trace, chains, frame);
        publish(status, phase);
        if (event) feedback.current?.(event);
      } catch {
        fail();
        return;
      }
      // Budget for voice, video and workout controls on slower phones.
      timeout = setTimeout(sample, Math.max(90, (performance.now() - now) * 2));
    }
    function visibilityChanged() {
      if (document.hidden && detector) {
        clear();
        publish('waiting');
      }
    }

    publish('loading');
    document.addEventListener('visibilitychange', visibilityChanged);
    loadDetector().then(model => {
      if (stopped) { model.close(); return; }
      detector = model;
      publish('waiting');
      sample();
    }).catch(fail);
    return () => {
      stopped = true;
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', visibilityChanged);
      detector?.close();
      clear();
    };
  }, [videoRef, active, retry]);

  return {
    current,
    view: {
      ...view, canvas,
      reset: () => setSetId(n => n + 1),
      retry: () => setRetry(n => n + 1),
    },
  };
}
