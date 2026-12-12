import {describe,it,expect} from 'vitest';
import {WORKOUT_TOOLS,toolsForLiveContext,isBlockedProgrammeEdit} from '../liveWorkoutTools.js';

describe('Live coach workout mode tools',()=>{
  const accountTools=[{functionDeclarations:[{name:'get_training_data'},{name:'add_workout_exercise'},{name:'change_workout_targets'},{name:'draft_workout'},{name:'log_food'}]}];
  it('exposes session edits while hiding programme-changing actions during a workout',()=>{
    const names=toolsForLiveContext(accountTools,true)[0].functionDeclarations.map(t=>t.name);
    expect(names).toEqual(['get_training_data','log_food','get_live_camera_status','get_current_workout','edit_session_workout']);
    expect(isBlockedProgrammeEdit('add_workout_exercise',true)).toBe(true);
    expect(isBlockedProgrammeEdit('change_workout_targets',true)).toBe(true);
    expect(isBlockedProgrammeEdit('rename_workout_day',true)).toBe(true);
    expect(isBlockedProgrammeEdit('draft_workout',true)).toBe(true);
    expect(isBlockedProgrammeEdit('log_food',true)).toBe(false);
  });
  it('leaves the regular coach and the source declarations unchanged outside a workout',()=>{
    expect(toolsForLiveContext(accountTools,false)[0].functionDeclarations.map(item=>item.name)).toEqual([...accountTools[0].functionDeclarations.map(item=>item.name),'get_live_camera_status']);
    expect(accountTools[0].functionDeclarations).toHaveLength(5);
    expect(isBlockedProgrammeEdit('add_workout_exercise',false)).toBe(false);
  });
  it('creates session declarations even when no other tools were supplied',()=>{
    const list=toolsForLiveContext([],true)[0].functionDeclarations;
    expect(list.slice(1)).toEqual(WORKOUT_TOOLS);
    expect(list[0].name).toBe('get_live_camera_status');
    expect(list.find(x=>x.name==='edit_session_workout').parameters.properties.action.enum).toEqual(['replace','add','targets']);
  });
});
