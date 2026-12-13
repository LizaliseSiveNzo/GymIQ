import { describe, expect, it } from 'vitest';
import { createLiveMovement } from '../liveMovement.js';
import { EXERCISE_DEFS, L, scoreResult } from '../poseMetrics.js';

// Normalised camera coordinates, independent of the detector and network.
const samples = {
  Squat: [
    { Hip:[.4,.2], Knee:[.4,.5], Ankle:[.4,.8] },
    { Hip:[.2,.5], Knee:[.4,.5], Ankle:[.4,.8] },
  ],
  'Push-Up': [
    { Shoulder:[.4,.2], Elbow:[.4,.5], Wrist:[.4,.8] },
    { Shoulder:[.2,.5], Elbow:[.4,.5], Wrist:[.4,.8] },
  ],
  'Sit-Up': [
    { Shoulder:[.1,.7], Hip:[.4,.7] },
    { Shoulder:[.38,.3], Hip:[.4,.7] },
  ],
  'Biceps Curl': [
    { Shoulder:[.3,.2], Elbow:[.3,.5], Wrist:[.3,.8] },
    { Shoulder:[.3,.2], Elbow:[.3,.5], Wrist:[.4,.27] },
  ],
  'Shoulder Press': [
    { Shoulder:[.4,.5], Elbow:[.2,.5], Wrist:[.2,.3] },
    { Shoulder:[.4,.5], Elbow:[.4,.3], Wrist:[.4,.1] },
  ],
  'Lateral Raise': [
    { Hip:[.4,.7], Shoulder:[.4,.35], Elbow:[.38,.53] },
    { Hip:[.4,.7], Shoulder:[.4,.35], Elbow:[.1,.35] },
  ],
};

function pose(left, right) {
  const points = [];
  for (const [side, joints] of [['l',left], ['r',right]]) {
    for (const [name, [x, y]] of Object.entries(joints || {})) {
      points[L[side + name]] = { x:side === 'l' ? x : 1 - x, y, visibility:.95 };
    }
  }
  return points;
}

function track(exercise) {
  const tracker = createLiveMovement(exercise);
  const [start, turn] = samples[exercise].map(shape => pose(shape, shape));
  const events = [];
  let time = 0;
  function feed(...frames) {
    for (const frame of frames) {
      time += 125;
      const reading = tracker.sample(frame, time, { width:360, height:640 });
      if (reading.event) events.push(reading.event);
    }
  }
  return { tracker, start, turn, feed, events };
}

describe('Live movement cycles', () => {
  it.each(Object.keys(EXERCISE_DEFS))('counts %s beyond the guide and rings once at each endpoint', exercise => {
    const { tracker, start, turn, feed, events } = track(exercise);
    feed(turn, turn, start, start, turn, start, start);
    expect(events).toEqual([]);
    for (let i=0; i<5; i++) feed(turn, turn, turn, start, start, start);
    expect(events).toEqual(Array(5).fill(['bottom','rep']).flat());
    expect(tracker.count()).toBe(5);
  });

  it.each(Object.keys(EXERCISE_DEFS))('drops interrupted %s reps without losing the total', exercise => {
    const { tracker, start, turn, feed } = track(exercise);
    feed(start, start, turn, turn, start, start, turn, turn, undefined, start, start);
    expect(tracker.count()).toBe(1);
    feed(turn, turn);
    expect(tracker.expire(3000)).toBe(true);
    tracker.sample(start, 3200);
    tracker.sample(start, 3400);
    expect(tracker.count()).toBe(1);
  });

  it.each(['Shoulder Press','Lateral Raise'])('needs both arms together for %s', exercise => {
    const { tracker, start, feed, events } = track(exercise);
    const [ready, raised] = samples[exercise];
    const half = pose(ready, raised);
    feed(start, start, half, half, start, start);
    expect(events).toEqual([]);
    expect(tracker.sample(pose(raised), 900).status).toBe('waiting');
    expect(scoreResult(exercise, { reps: 1 }).score).toBeNull();
  });

  it('cannot splice together a curl from opposite arms or from frozen video', () => {
    const { tracker, feed, events } = track('Biceps Curl');
    const [ready, flexed] = samples['Biceps Curl'];
    feed(pose(ready), pose(ready), pose(null, flexed), pose(null, flexed), pose(null, ready));
    expect(events).toEqual([]);
    tracker.sample(pose(null, ready), 750);
    tracker.sample(pose(null, flexed), 875);
    tracker.sample(pose(null, flexed), 1000);
    tracker.sample(pose(null, ready), 3000);
    tracker.sample(pose(null, ready), 3125);
    expect(tracker.count()).toBe(0);
  });

  it('prefers the visible limb, then ignores confidence changes until the rep ends', () => {
    const { tracker, start, feed } = track('Biceps Curl');
    start[L.lWrist].visibility = .7;
    const turn = pose(...samples['Biceps Curl']);
    turn[L.rWrist].visibility = .65;
    feed(start, start, turn, turn, start, start);
    expect(tracker.count()).toBe(1);
    turn[L.rWrist].visibility = .2;
    expect(tracker.sample(turn, 875).status).toBe('waiting');
  });
});
