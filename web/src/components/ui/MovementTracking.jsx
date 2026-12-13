import { useRef } from 'react';
import { EXERCISE_DEFS } from '../../lib/poseMetrics.js';
import { GUIDE_REPS } from '../../lib/repFeedback.js';
import './movementTracking.css';

const poses = {
  Squat: [15, 4, 'M14 8l-5 7 9 1-2 8h4M13 10l5 2h7'],
  'Push-Up': [23, 9, 'M19 12L3 19v3M18 13l-2 4 4 5h4'],
  'Sit-Up': [5, 9, 'M7 13l6 8 6-9 5 9h2M8 14l6 1 4-2'],
  'Biceps Curl': [12, 4, 'M12 8v9l-3 7M12 17l4 7M13 9l2 7 6-6M19 8l4 4'],
  'Lateral Raise': [14, 4, 'M14 8v9l-5 7M14 17l5 7M2 10h24'],
  'Shoulder Press': [14, 6, 'M14 10v7l-4 7M14 17l4 7M6 4v8h16V4M3 4h6M19 4h6'],
};

function MovementIcon({ exercise }) {
  const [x, y, path] = poses[exercise];
  return <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx={x} cy={y} r="2.5" fill="currentColor" stroke="none" />
    <path d={path} />
  </svg>;
}

function cue(def, view) {
  if (view.status === 'loading') return 'Starting tracker…';
  if (view.status === 'error') return 'Tracker unavailable';
  if (view.status !== 'tracking') return def.setup;
  if (view.phase === 'unarmed') return def.ready;
  if (view.phase === 'down') return def.returning;
  if (view.flash) return view.reps === GUIDE_REPS ? 'Guide complete' : 'Rep counted';
  return view.reps >= GUIDE_REPS ? 'Tracking' : 'Ready';
}

export function MovementOverlay({ exercise, view = {} }) {
  const def = EXERCISE_DEFS[exercise];
  const reps = view.reps ?? 0;
  return <>
    <canvas className="movement-trace" ref={view.canvas} aria-hidden="true" />
    <div className="movement-count" aria-label={`${reps} estimated reps`}>
      <strong aria-hidden="true" key={reps}>{reps}</strong>
      <span>REPS</span>
      <div className="movement-guide" aria-hidden="true">
        {Array.from({ length: GUIDE_REPS }, (_, i) => <i key={i} className={reps > i ? 'filled' : ''} />)}
      </div>
    </div>
    <div className="movement-caption" role="status">
      <span>{def.label}{view.status === 'tracking' ? ' · Tracking' : view.status === 'waiting' ? ' · Out of view' : ''}</span>
      <strong>{cue(def, view)}</strong>
    </div>
  </>;
}

export default function MovementTracking({
  cameraAvailable, cameraEnabled, exercise, view = {}, onChange, sound = true, onSound, onTestSound,
}) {
  const panel = useRef(null);
  if (!cameraEnabled) return null;
  const selected = EXERCISE_DEFS[exercise];
  const busy = !cameraAvailable || view.status === 'loading';
  function closePanel() {
    panel.current.open = false;
    panel.current.querySelector('summary').focus({ preventScroll: true });
  }
  function choose(value) {
    closePanel();
    onChange(value);
  }

  return (
    <details ref={panel} className="live-movement">
      <summary>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M5 12h4l2-5 3 10 2-5h3" />
        </svg>
        <span>Movement tracking</span>
        <small>{view.status === 'error' ? 'Retry' : selected?.label || 'Choose'}</small>
      </summary>
      <div className="movement-body">
        <div className="movement-grid" role="group" aria-label="Choose a movement">
          {Object.entries(EXERCISE_DEFS).map(([key, def]) => (
            <button type="button" key={key} aria-pressed={key === exercise} disabled={!cameraAvailable}
              onClick={() => choose(key)}>
              <MovementIcon exercise={key} />{def.label}
            </button>
          ))}
        </div>
        <p>{selected ? selected.setup : 'Choose a movement, then follow the three-rep guide.'}</p>
        <div className="movement-sound">
          <label className="live-rep-sound">
            <input type="checkbox" checked={sound} onChange={e => onSound?.(e.target.checked)} />
            Rep sounds
          </label>
          {sound && <button type="button" onClick={onTestSound}>Test sound</button>}
        </div>
        {selected && <div className="movement-actions">
          <button type="button" onClick={() => choose('')}>Stop tracking</button>
          {view.status === 'error'
            ? <button type="button" onClick={() => { closePanel(); view.retry?.(); }}>Retry</button>
            : <button type="button" disabled={busy || !view.reps}
                onClick={() => { closePanel(); view.reset?.(); }}>New set</button>}
        </div>}
        <small>Reps are estimates. Counting continues past three. The coach sees occasional camera frames.</small>
      </div>
    </details>
  );
}
