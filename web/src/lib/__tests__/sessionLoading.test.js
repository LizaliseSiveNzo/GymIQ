import {describe,it,expect,vi} from 'vitest';
import {startSessionBackground,optionalWithTimeout,sessionRestSeconds} from '../sessionLoading.js';
import {loadRecentExerciseProgress} from '../loadExerciseProgress.js';

describe('fast workout startup',()=>{
 it('loads optional jobs independently when another job hangs or fails',async()=>{
  const fast=vi.fn(),failed=vi.fn(),slow=vi.fn();
  startSessionBackground([{load:()=>new Promise(()=>{}),success:slow,failure:slow},{load:()=>Promise.reject(Error('offline')),success:vi.fn(),failure:failed},{load:()=>Promise.resolve('ready'),success:fast,failure:vi.fn()}]);
  await vi.waitFor(()=>expect(fast).toHaveBeenCalledWith('ready'));
  expect(failed).toHaveBeenCalledOnce();expect(slow).not.toHaveBeenCalled();
 });
 it('ignores background results after a session closes',async()=>{
  let complete,cancelled=false;const success=vi.fn();
  startSessionBackground([{load:()=>new Promise(resolve=>{complete=resolve;}),success,failure:vi.fn()}],()=>cancelled);
  await Promise.resolve();cancelled=true;complete('late');await Promise.resolve();await Promise.resolve();
  expect(success).not.toHaveBeenCalled();
 });
 it('bounds optional week loading and uses the configured exercise rest',async()=>{
  vi.useFakeTimers();try{const request=optionalWithTimeout(()=>new Promise(()=>{}),100);const rejection=expect(request).rejects.toThrow('timed out');await vi.advanceTimersByTimeAsync(100);await rejection;}finally{vi.useRealTimers();}
  expect(sessionRestSeconds({restSeconds:135})).toBe(135);expect(sessionRestSeconds({})).toBe(90);expect(sessionRestSeconds({restSeconds:-1})).toBe(90);
 });
 it('requests the active exercise and builds defaults from its last session',async()=>{
  const rpc=vi.fn(async()=>({data:[{id:'s1',exercise_id:'id1',exercise_name:'Squat',log_id:'w1',completed_at:'2026-12-01',created_at:'2026-12-01',completed:true,set_type:'normal',set_number:1,weight:40,reps:8}]}));
  const result=await loadRecentExerciseProgress({exerciseId:'id1',name:'Squat'},{rpc});
  expect(rpc).toHaveBeenCalledWith('recent_exercise_progress',{p_exercise_id:'id1',p_name:'Squat'});
  expect(result[0].last.sets[0]).toMatchObject({weight:40,reps:8});
 });
});
