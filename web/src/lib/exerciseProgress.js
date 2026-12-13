import { e1rm, topVolume } from './engines/prs.js';
export const progressKey = (row) => row.exercise_id || `name:${String(row.exercise_name || '').trim().toLowerCase()}`;

function isWorkingSet(row) {
  return row.completed_at && row.completed !== false && row.set_type !== 'warmup'
    && !row.cancelled_at && !row.excluded;
}

function newestFirst(a, b) {
  return String(b.completed_at).localeCompare(String(a.completed_at))
    || String(b.created_at).localeCompare(String(a.created_at));
}

function performances(row) {
  const right = { weight: Number(row.weight) || 0, reps: Number(row.reps) || 0, side: row.reps_left != null ? 'R' : null, row };
  const left = { weight: Number(row.weight_left) || 0, reps: Number(row.reps_left) || 0, side: 'L', row };
  return [right, left].filter(set => set.reps > 0 && set.weight >= 0);
}

// A record always refers to a real performance on one side of the body.
function updateRecords(group, performance) {
  const { weight, reps } = performance;
  const { bestWeight, bestReps } = group;
  if (!bestWeight || weight > bestWeight.weight || (weight === bestWeight.weight && reps > bestWeight.reps)) {
    group.bestWeight = performance;
  }
  if (!bestReps || reps > bestReps.reps || (reps === bestReps.reps && weight > bestReps.weight)) {
    group.bestReps = performance;
  }
  group.estimatedMax = Math.max(group.estimatedMax, e1rm(weight, reps));
}

function finishGroup({ sessionsById, ...group }) {
  // Map insertion order preserves the most recent session first, even when
  // a session's sets were interleaved with other logs in the response.
  const sessions = [...sessionsById.values()];
  for (const session of sessions) {
    session.sets.sort((a, b) => a.set_number - b.set_number || String(a.created_at).localeCompare(String(b.created_at)));
  }
  const last = sessions[0];
  const lastBest = last.sets.reduce((best, row) => {
    const difference = (Number(row.weight) || 0) - (Number(best.weight) || 0)
      || (Number(row.reps) || 0) - (Number(best.reps) || 0);
    return difference > 0 ? row : best;
  });
  return { ...group, sessions, last, lastBest };
}

export function buildExerciseProgress(rows = []) {
  const groups = new Map();
  for (const row of rows.filter(isWorkingSet).sort(newestFirst)) {
    const candidates = performances(row);
    if (!candidates.length) continue;

    const key = progressKey(row);
    if (!groups.has(key)) {
      groups.set(key, {
        key, exerciseId: row.exercise_id, name: row.exercise_name,
        sessionsById: new Map(), sets: [], bestWeight: null, bestReps: null,
        estimatedMax: 0, topVolume: 0,
      });
    }
    const group = groups.get(key);
    const { sessionsById } = group;
    if (!sessionsById.has(row.log_id)) {
      sessionsById.set(row.log_id, { id: row.log_id, date: row.completed_at, sets: [] });
    }
    sessionsById.get(row.log_id).sets.push(row);
    group.sets.push(row);
    for (const candidate of candidates) updateRecords(group, candidate);
    group.topVolume = Math.max(group.topVolume, topVolume(row.weight, row.reps, row.weight_left, row.reps_left));
  }
  return Array.from(groups.values(), finishGroup).sort((a, b) => a.name.localeCompare(b.name));
}

export function previousFor(progress, item, rowIndex = 0) {
  const found = progress.find(p => p.key === (item.exerciseId || `name:${String(item.name).trim().toLowerCase()}`));
  if (!found) return null;
  const set = found.last.sets[rowIndex] || found.lastBest;
  return { weight: Number(set.weight) || 0, reps: Number(set.reps) || 0, progress: found };
}
export function setDescription(row) {
  const load = (weight) => Number(weight) > 0 ? `${Number(weight)} kg` : 'Bodyweight';
  const right = `${load(row.weight)} × ${Number(row.reps) || 0}`;
  return row.reps_left != null ? `R ${right} · L ${load(row.weight_left)} × ${Number(row.reps_left) || 0}` : right;
}
