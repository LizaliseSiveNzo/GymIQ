import { createAnalyzer } from './poseMetrics.js';
import { repTransition } from './repFeedback.js';

const MAX_GAP_MS = 850;

// A frozen camera can still have readyState >= 2. Require fresh video and
// consecutive samples at each endpoint before sounding a bell.
export function createLiveMovement(exercise) {
  const analyzer = createAnalyzer(exercise, { stableFrames: 2 });
  let lastFrame = null;
  function interrupt() {
    analyzer.invalidate();
    lastFrame = null;
  }
  function expire(now) {
    if (lastFrame == null || now - lastFrame < MAX_GAP_MS) return false;
    interrupt();
    return true;
  }
  return {
    exercise, interrupt, expire,
    count: () => analyzer.live().reps,
    sample(landmarks, now, frame) {
      expire(now);
      lastFrame = now;
      const before = analyzer.live();
      const chains = analyzer.push(landmarks, now / 1000, frame);
      const after = analyzer.live();
      return {
        status: chains ? 'tracking' : 'waiting',
        phase: after.state, reps: after.reps, chains,
        event: chains ? repTransition(before, after) : null,
      };
    },
  };
}

// The canvas and video use the same intrinsic aspect ratio and object-fit.
// These points stay in the display layer, separate from the AI camera stream.
export function paintTrace(canvas, chains, frame) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!chains) return;
  const { width, height } = frame;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const unit = Math.max(width, height) / 460;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const points of chains) {
    ctx.beginPath();
    for (const point of points) ctx.lineTo(point.x * width, point.y * height);
    ctx.strokeStyle = '#0b251fac';
    ctx.lineWidth = 5 * unit;
    ctx.stroke();
    ctx.strokeStyle = '#93ffd0';
    ctx.lineWidth = 2.5 * unit;
    ctx.stroke();
    for (const point of points) {
      ctx.beginPath();
      ctx.arc(point.x * width, point.y * height, 4 * unit, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.strokeStyle = '#126449';
      ctx.lineWidth = 1.6 * unit;
      ctx.stroke();
    }
  }
}
