/*
 * Copyright © 2026 Lizalise Nzo. All rights reserved.
 * GymIQ — proprietary and confidential. See LICENSE.
 */

// On-device pose maths for the hybrid AI form checker. MediaPipe BlazePose gives
// 33 landmarks; we derive joint angles, count reps with a simple state machine,
// and score technique with transparent rules. No server, no per-check cost.

export const L = { // BlazePose landmark indices we use
  lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16,
  lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28,
};

// Interior angle at point b (degrees) formed by a-b-c.
export function angle(a, b, c, frame = {}) {
  if (!a || !b || !c) return null;
  const width = frame.width || 1, height = frame.height || 1;
  const abx = (a.x - b.x) * width, aby = (a.y - b.y) * height;
  const cbx = (c.x - b.x) * width, cby = (c.y - b.y) * height;
  const dot = abx * cbx + aby * cby;
  const mA = Math.hypot(abx, aby), mC = Math.hypot(cbx, cby);
  if (!mA || !mC) return null;
  let cos = dot / (mA * mC);
  cos = Math.max(-1, Math.min(1, cos));
  return (Math.acos(cos) * 180) / Math.PI;
}

// Angle of vector b->a from vertical (0 = straight up, 90 = horizontal).
export function fromVertical(a, b, frame = {}) {
  if (!a || !b) return null;
  const dx = (a.x - b.x) * (frame.width || 1), dy = (a.y - b.y) * (frame.height || 1);
  return (Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI;
}

const sides = ['l', 'r'];
const leg = ['Hip', 'Knee', 'Ankle'];
const arm = ['Shoulder', 'Elbow', 'Wrist'];

function visible(point) {
  return point?.visibility > 0.5 && Number.isFinite(point.x) && Number.isFinite(point.y)
    && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
}

// Start and turn are camera thresholds for counting, not technique targets.
// A return to the start position completes the rep.
export const EXERCISE_DEFS = {
  Squat: {
    label: 'Squat', joints: leg, start: 155, turn: 100,
    setup: 'Side view · hips to feet', ready: 'Start standing', returning: 'Return to standing',
  },
  'Push-Up': {
    label: 'Push-up', joints: arm, start: 155, turn: 100,
    setup: 'Side view · shoulders to hands', ready: 'Start with arms extended', returning: 'Return to the top',
  },
  'Sit-Up': {
    label: 'Sit-up', joints: ['Shoulder', 'Hip'], start: 72, turn: 38,
    setup: 'Side view · shoulders to hips', ready: 'Start lying back', returning: 'Return to the mat',
    measure: ([shoulder, hip], frame) => fromVertical(shoulder, hip, frame),
    valid: ([shoulder, hip]) => shoulder.y <= hip.y + 0.06,
  },
  'Biceps Curl': {
    label: 'Biceps curl', joints: arm, start: 145, turn: 70,
    setup: 'Side view · one arm in frame', ready: 'Start with arm lowered', returning: 'Lower to the start',
    valid: ([shoulder, elbow]) => elbow.y > shoulder.y,
  },
  'Lateral Raise': {
    label: 'Lateral raise', joints: ['Hip', 'Shoulder', 'Elbow'], both: true, start: 25, turn: 72,
    setup: 'Front view · both elbows and hips', ready: 'Start with arms down', returning: 'Lower both arms',
  },
  'Shoulder Press': {
    label: 'Shoulder press', joints: arm, both: true, start: 115, turn: 150,
    setup: 'Front view · both hands overhead', ready: 'Start with elbows bent', returning: 'Return to the start',
    valid: ([, elbow, wrist]) => wrist.y < elbow.y,
  },
};

function readSide(def, landmarks, side, frame) {
  const points = def.joints.map(joint => landmarks?.[L[side + joint]]);
  if (!points.every(visible) || (def.valid && !def.valid(points))) return null;
  if (points.length === 2 && points[0].x === points[1].x && points[0].y === points[1].y) return null;
  const value = def.measure ? def.measure(points, frame) : angle(...points, frame);
  if (!Number.isFinite(value)) return null;
  return { side, points, value, confidence: Math.min(...points.map(p => p.visibility)) };
}

function readPose(def, landmarks, frame, lockedSide) {
  const readings = (lockedSide ? [lockedSide] : sides)
    .map(side => readSide(def, landmarks, side, frame)).filter(Boolean);
  if (!readings.length || (def.both && readings.length < 2)) return null;
  if (!def.both) {
    // Stay on the same limb for the entire cycle, including on alternating curls.
    const best = readings.reduce((a, b) => {
      // When both arms are clear, favour the shoulder closest to the lens.
      if (Math.abs(a.confidence - b.confidence) < 0.05 && Number.isFinite(a.points[0].z) && Number.isFinite(b.points[0].z)) {
        return a.points[0].z <= b.points[0].z ? a : b;
      }
      return a.confidence >= b.confidence ? a : b;
    });
    return [best];
  }
  return readings;
}

function torsoAtTurn(exercise, landmarks, side, frame) {
  if (exercise !== 'Squat' && exercise !== 'Push-Up') return null;
  const [shoulder, hip, knee] = ['Shoulder', 'Hip', 'Knee'].map(joint => landmarks[L[side + joint]]);
  if (!visible(shoulder) || !visible(hip)) return null;
  if (exercise === 'Squat') return fromVertical(shoulder, hip, frame);
  if (!visible(knee)) return null;
  const alignment = angle(shoulder, hip, knee, frame);
  return alignment == null ? null : Math.abs(180 - alignment);
}

export function createAnalyzer(exercise, { stableFrames = 1 } = {}) {
  if (!Object.hasOwn(EXERCISE_DEFS, exercise)) throw new Error('Unsupported movement');
  const def = EXERCISE_DEFS[exercise];
  const rising = def.turn > def.start;
  const perRep = [];
  let frames = 0, tracked = 0;
  let state = 'unarmed', side = null, streak = 0, repStart = 0;
  let extreme = null, torso = null;

  function invalidate() {
    state = 'unarmed';
    side = null;
    streak = 0;
    extreme = torso = null;
  }

  return {
    def: {
      ...def,
      primary: (landmarks, frame) => readPose(def, landmarks, frame)?.[0].value ?? null,
    },
    push(landmarks, seconds, frame) {
      frames++;
      const readings = readPose(def, landmarks, frame, side);
      if (!readings) {
        invalidate();
        return null;
      }
      tracked++;
      if (!def.both) side = readings[0].side;
      const atStart = readings.every(r => rising ? r.value <= def.start : r.value >= def.start);
      const atTurn = readings.every(r => rising ? r.value >= def.turn : r.value <= def.turn);
      const reached = state === 'up' ? atTurn : atStart;
      streak = reached ? streak + 1 : 0;

      // 'up' and 'down' are the legacy start and turnaround states used by the bell.
      const value = readings[0].value;
      if (state === 'down' && (rising ? value > extreme : value < extreme)) {
        extreme = value;
        torso = torsoAtTurn(exercise, landmarks, side, frame);
      }
      if (streak >= stableFrames) {
        streak = 0;
        if (state === 'up') {
          state = 'down';
          repStart = seconds;
          extreme = value;
          torso = torsoAtTurn(exercise, landmarks, side, frame);
        } else {
          if (state === 'down') {
            perRep.push({
              [rising ? 'maxAngle' : 'minAngle']: Math.round(extreme),
              torso: torso == null ? null : Math.round(torso),
              dur: +(seconds - repStart).toFixed(2),
            });
          }
          state = 'up';
        }
      }
      return readings.map(reading => reading.points);
    },
    live: () => ({ reps: perRep.length, state }),
    invalidate,
    finish: () => ({ reps: perRep.length, perRep, coverage: frames ? tracked / frames : 0 }),
  };
}

// Turn measured reps into a 0–100 score + colour-coded coaching cues.
export function scoreResult(exercise, res) {
  if (exercise !== 'Squat' && exercise !== 'Push-Up') {
    return { score: null, reps: res.reps, summary: 'Rep count only.', cues: [], metrics: res };
  }
  const cues = [];
  let score = 100;
  if (!res.reps || res.perRep.length === 0) {
    return { score: 0, reps: 0, summary: 'No full reps were detected. Make sure your whole body is in frame and side-on to the camera.', cues: [{ level: 'bad', title: 'No reps detected', detail: 'Frame your whole body, film from the side, and complete full reps.' }], metrics: res };
  }
  const depths = res.perRep.map((r) => r.minAngle);
  const avgDepth = Math.round(depths.reduce((a, b) => a + b, 0) / depths.length);
  const torsos = res.perRep.map((r) => r.torso).filter((t) => t != null);
  const avgTorso = torsos.length ? Math.round(torsos.reduce((a, b) => a + b, 0) / torsos.length) : null;
  const depthSpread = Math.max(...depths) - Math.min(...depths);

  if (exercise === 'Squat') {
    if (avgDepth <= 95) cues.push({ level: 'good', title: 'Great depth', detail: `Knees bent to ~${avgDepth}° at the bottom — at or below parallel. Strong range.` });
    else if (avgDepth <= 110) { score -= 8; cues.push({ level: 'warn', title: 'Just above parallel', detail: `Bottoming at ~${avgDepth}°. Aim for a touch deeper if mobility allows.` }); }
    else { score -= 20; cues.push({ level: 'bad', title: 'Shallow depth', detail: `Only reaching ~${avgDepth}°. Sit down more to break parallel for full benefit.` }); }
    if (avgTorso != null) {
      if (avgTorso <= 45) cues.push({ level: 'good', title: 'Upright torso', detail: `Torso stayed ~${avgTorso}° from vertical — good bracing.` });
      else if (avgTorso <= 55) { score -= 8; cues.push({ level: 'warn', title: 'Some forward lean', detail: `Torso tips to ~${avgTorso}°. Brace harder and keep the bar over midfoot.` }); }
      else { score -= 15; cues.push({ level: 'bad', title: 'Excessive forward lean', detail: `Torso at ~${avgTorso}° from vertical. Chest is dipping — brace and keep more upright.` }); }
    }
  } else { // Push-Up
    if (avgDepth <= 95) cues.push({ level: 'good', title: 'Full depth', detail: `Elbows bent to ~${avgDepth}° — chest travelling to a solid bottom position.` });
    else if (avgDepth <= 115) { score -= 10; cues.push({ level: 'warn', title: 'Partial depth', detail: `Bottoming at ~${avgDepth}°. Lower your chest closer to the floor.` }); }
    else { score -= 22; cues.push({ level: 'bad', title: 'Shallow reps', detail: `Only reaching ~${avgDepth}°. Increase range for full-rep credit.` }); }
    if (avgTorso != null) {
      if (avgTorso <= 12) cues.push({ level: 'good', title: 'Straight body line', detail: 'Hips stayed in line with shoulders and knees — solid plank position.' });
      else { score -= 12; cues.push({ level: 'warn', title: 'Hips out of line', detail: `Body line deviates ~${avgTorso}°. Brace the core so hips don’t sag or pike.` }); }
    }
  }
  if (depthSpread > 25) { score -= 8; cues.push({ level: 'warn', title: 'Inconsistent depth', detail: `Depth varied ${depthSpread}° across reps — likely fatigue. Keep every rep the same range.` }); }
  if (res.coverage < 0.6) cues.push({ level: 'warn', title: 'Partial tracking', detail: 'Body wasn’t fully visible for part of the clip — results are approximate. Film side-on with your whole body in frame.' });

  score = Math.max(0, Math.min(100, Math.round(score)));
  const summary = score >= 88 ? 'Strong, clean technique — minor polish only.'
    : score >= 75 ? 'Solid form with a couple of fixable points.'
    : score >= 55 ? 'Decent effort — focus on the flagged fundamentals.'
    : 'Lots to gain — work the basics below and re-film.';
  return { score, reps: res.reps, summary, cues, metrics: { avgDepth, avgTorso, depthSpread, coverage: +res.coverage.toFixed(2), perRep: res.perRep } };
}

// Skeleton connections for the overlay.
export const CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];

