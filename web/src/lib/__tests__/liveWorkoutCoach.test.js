import {describe,expect,it} from 'vitest';
import {currentWorkoutForCoach,validateCoachSessionSwap} from '../liveWorkoutCoach.js';

const item={key:'pe_1',name:'Goblet squat',exerciseId:'squat',scheme:{sets:3,repMin:8,repMax:12,restSeconds:90}};
const makeState=()=>({active:item,plan:[item],done:{},progress:[],availableEquipment:['dumbbell'],logId:'session'});

describe('coach inside a workout',()=>{
  it('reports the active exercise without inventing a previous result',()=>{
    expect(currentWorkoutForCoach(makeState())).toMatchObject({status:'ok',exercise:{name:'Goblet squat',completed_sets:0},last_session:null});
  });
  it('allows an available replacement but protects logged and pending sets',()=>{
    const state=makeState(),replacement={id:'lunge',equipment_ids:['dumbbell']};
    expect(validateCoachSessionSwap(state,state,replacement,0)).toBe(item);
    expect(()=>validateCoachSessionSwap(state,{...state,done:{pe_1:[{}]}},replacement,0)).toThrow('logged sets');
    expect(()=>validateCoachSessionSwap(state,state,replacement,1)).toThrow('pending sets');
  });
  it('rejects stale plans, duplicate exercises and unavailable equipment',()=>{
    const state=makeState();
    expect(()=>validateCoachSessionSwap(state,{...state,plan:[...state.plan]},{id:'lunge',equipment_ids:[]},0)).toThrow('workout changed');
    expect(()=>validateCoachSessionSwap(state,state,{id:'press',equipment_ids:['barbell']},0)).toThrow('equipment');
    const withDuplicate={...state,plan:[item,{key:'pe_2',exerciseId:'lunge'}]};
    expect(()=>validateCoachSessionSwap(withDuplicate,withDuplicate,{id:'lunge',equipment_ids:[]},0)).toThrow('already in this workout');
  });
});

