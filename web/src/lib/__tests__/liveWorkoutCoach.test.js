import {describe,expect,it} from 'vitest';
import {currentWorkoutForCoach,validateCoachSessionSwap,buildCoachSessionPlan} from '../liveWorkoutCoach.js';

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
  it('reports every visible exercise with stable keys and logged-set counts',()=>{
    const other={...item,key:'pe_2',name:'Press',exerciseId:'press'};
    const state={...makeState(),plan:[item,other],done:{pe_2:[{completed:true,weight:40,reps:8},{completed:true,set_type:'warmup'}]}};
    expect(currentWorkoutForCoach(state).exercises).toMatchObject([{key:'pe_1',current:true},{key:'pe_2',completed_sets:1,current:false,logged_sets:[{weight_kg:40,reps:8},{}]}]);
  });
  it('changes only the requested exercise and keeps recorded progress',()=>{
    const other={...item,key:'pe_2',name:'Press',exerciseId:'press'};
    const state={...makeState(),plan:[item,other],done:{pe_1:[{completed:true}]}};
    const change=buildCoachSessionPlan(state,{action:'targets',key:'pe_2',sets:4,rep_min:10,rep_max:12});
    expect(change.plan[0]).toBe(item);
    expect(change.plan[1].scheme).toMatchObject({sets:4,repMin:10,repMax:12});
    expect(state.done.pe_1).toHaveLength(1);
    expect(()=>buildCoachSessionPlan(state,{action:'remove',key:'pe_1'})).toThrow('logged sets');
    expect(()=>buildCoachSessionPlan(state,{action:'replace',key:'pe_1'}, {id:'row',name:'Row'})).toThrow('logged sets');
    expect(()=>buildCoachSessionPlan({...state,done:{pe_1:[{set_number:3,completed:true}]}},{action:'targets',key:'pe_1',sets:2})).toThrow('sets already logged');
    expect(()=>buildCoachSessionPlan(state,{action:'remove',key:'pe_2'})).toThrow('not available');
  });
  it('validates addition, duplicates, equipment, targets and pending writes',()=>{
    const state=makeState(),lunge={id:'lunge',name:'Lunge',equipment_ids:['dumbbell']};
    expect(buildCoachSessionPlan(state,{action:'add'},lunge).plan).toHaveLength(2);
    expect(()=>buildCoachSessionPlan(state,{action:'add'},{id:'squat',name:'Goblet squat'})).toThrow('already in this workout');
    expect(()=>buildCoachSessionPlan(state,{action:'add'},{id:'press',name:'Press',equipment_ids:['barbell']})).toThrow('equipment');
    expect(()=>buildCoachSessionPlan(state,{action:'targets',sets:0})).toThrow('sets');
    expect(()=>buildCoachSessionPlan(state,{action:'targets',rep_min:20,rep_max:10})).toThrow('minimum');
    expect(()=>buildCoachSessionPlan(state,{action:'targets',sets:4},null,1)).toThrow('finish saving');
  });
  it('lets the coach propose the first exercise in an empty active session',()=>{
    const state={...makeState(),active:null,plan:[]},lunge={id:'lunge',name:'Lunge',equipment_ids:['dumbbell']};
    expect(currentWorkoutForCoach(state)).toMatchObject({status:'ok',exercise:null,exercises:[]});
    expect(buildCoachSessionPlan(state,{action:'add'},lunge).plan).toHaveLength(1);
    expect(()=>buildCoachSessionPlan(state,{action:'targets',sets:4})).toThrow('not in the current workout');
    expect(()=>buildCoachSessionPlan({...state,logId:null},{action:'add'},lunge)).toThrow('no active workout');
  });
});


