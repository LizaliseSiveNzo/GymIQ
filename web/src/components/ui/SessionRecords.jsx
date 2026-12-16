import {useResearchView} from '../../context/Research.jsx';
import { useEffect, useRef, useState } from 'react';
import { useInsightCatalog } from './ExerciseInsight.jsx';
import { ExerciseRecordDetails } from './ExerciseProgressList.jsx';
import { previousFor, setDescription } from '../../lib/exerciseProgress.js';
import './sessionRecords.css';

function muscleGroups(catalog, item, progress) {
  if (!catalog || !item.exerciseId) return [];
  const exercises = new Map(catalog.exercises.map(ex => [ex.id, ex]));
  const active = exercises.get(item.exerciseId);
  if (!active) return [];
  const secondary = Object.entries(active.secondary_muscle_fraction || {})
    .filter(([, fraction]) => Number(fraction) > 0).map(([id]) => id);
  const ids = new Set([active.primary_muscle_id, ...secondary].filter(Boolean));
  return Array.from(ids, id => ({
    id,
    name: catalog.muscles.find(m => m.id === id)?.name || id,
    records: progress.filter(p => p.exerciseId !== item.exerciseId &&
      exercises.get(p.exerciseId)?.primary_muscle_id === id),
  }));
}

export function RecordPanel({ item, progress, historyStatus, onClose }) {
  const { data } = useInsightCatalog(Boolean(item.exerciseId));
  const groups = muscleGroups(data, item, progress);
  const current = previousFor(progress, item)?.progress;
  const ready = historyStatus === 'ready';
  const related = groups.filter(group => group.records.length);

  return <div className="insight-guide">
    <header className="insight-guide-header">
      <div>
        <span className="insight-eyebrow">PERSONAL RECORDS</span>
        <h2>{item.name}</h2>
        {groups.length > 0 && <p>{groups.map(group => group.name).join(' · ')}</p>}
      </div>
      <button type="button" className="insight-close" aria-label="Close exercise records" onClick={onClose}>×</button>
    </header>
    {!ready && <>
      <p role="status">{historyStatus === 'loading' ? 'Loading personal records…' : 'Full exercise records are unavailable right now.'}</p>
      {current && <p>Last session · {setDescription(current.lastBest)}</p>}
    </>}
    {ready && (current ? <>
      <ExerciseRecordDetails record={current} inSession />
      <p className="records-note">Only working sets from finished workouts count.</p>
    </> : <p>No records yet for {item.name}. Log a working set and finish your workout to see it here.</p>)}
    {ready && related.length > 0 && <details className="exercise-progress-history">
      <summary>Records for the same muscles</summary>
      {related.map(group => <section key={group.id}>
        <h3 className="insight-eyebrow">{group.name}</h3>
        {group.records.map(record => <details className="related-record" key={record.key}>
          <summary>{record.name}</summary>
          <ExerciseRecordDetails record={record} inSession />
        </details>)}
      </section>)}
    </details>}
  </div>;
}

export default function SessionRecords({ item, progress, historyStatus, icon }) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  useResearchView(open?'view_records':null);
  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  const close = () => dialog.current.close();
  return <>
    <button type="button" className="insight-session-button" aria-haspopup="dialog"
      aria-label={`View exercise records for ${item.name}`}
      onClick={() => setOpen(true)}>
      {icon}Records
    </button>
    <dialog ref={dialog} className="insight-dialog session-records" aria-label={`${item.name} records`}
      onClose={() => setOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      {open && <RecordPanel item={item} progress={progress} historyStatus={historyStatus} onClose={close} />}
      <button type="button" className="insight-done" onClick={close}>Back to workout</button>
    </dialog>
  </>;
}
