export const MANUAL_WORKOUT_PREFIX='GYMIQ_MANUAL_ACTIVITY:';
export function manualWorkoutName(note) {
 return typeof note==='string'&&note.startsWith(MANUAL_WORKOUT_PREFIX)?note.slice(MANUAL_WORKOUT_PREFIX.length).trim():null;
}
