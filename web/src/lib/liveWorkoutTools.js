const sessionActions = new Set(['draft_workout','change_workout_targets','add_workout_exercise','replace_workout_exercise','remove_workout_exercise','create_workout_day']);

export const WORKOUT_TOOLS = [
  {name:'get_current_workout',description:'Read the active workout: all exercises, their exact session keys, targets, completed sets and the exercise currently open. Call before modifying a session.'},
  {name:'edit_session_workout',description:'Change only this in-progress workout after the user explicitly asks. Use action replace, add, or targets. For replace or targets use the exact key returned by get_current_workout, including when the user means the current exercise. For replace/add use an exact exercise_id from the exercise library. Targets change the planned sets, rep range or rest, not records of performed sets. Never erase or alter completed sets; never claim a change unless the result says updated.',parameters:{type:'object',properties:{action:{type:'string',enum:['replace','add','targets']},key:{type:'string',description:'Exact session exercise key from get_current_workout.'},exercise_id:{type:'string',description:'Exact exercise library ID to add or replace with.'},sets:{type:'integer',description:'Planned number of sets.'},rep_min:{type:'integer',description:'Lower end of planned rep range.'},rep_max:{type:'integer',description:'Upper end of planned rep range.'},rest_seconds:{type:'integer',description:'Rest between sets, in seconds.'}},required:['action']}},
];

// Programme edits are intentionally unavailable during a session. A model may
// otherwise choose a broader, permanent edit for a request about today's workout.
export function toolsForLiveContext(tools, workout) {
  const result=(tools||[]).map(tool=>({...tool,functionDeclarations:tool.functionDeclarations?.filter(item=>!workout||!sessionActions.has(item.name))}));
  const camera={name:'get_live_camera_status',description:'Check camera availability and, when explicitly enabled, an approximate on-device movement count. Camera status alone does not indicate what the image shows. Tracking is not a form assessment.'};
  const target=result.find(tool=>Array.isArray(tool.functionDeclarations));
  if(target)target.functionDeclarations.push(camera);else result.push({functionDeclarations:[camera]});
  if(workout){const declarations=result.find(tool=>Array.isArray(tool.functionDeclarations));if(declarations)declarations.functionDeclarations.push(...WORKOUT_TOOLS);else result.push({functionDeclarations:[...WORKOUT_TOOLS]});}
  return result;
}

export function isBlockedProgrammeEdit(name, workout) { return Boolean(workout && sessionActions.has(name)); }
