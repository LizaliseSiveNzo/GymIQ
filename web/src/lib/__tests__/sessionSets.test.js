import {describe,it,expect,vi} from 'vitest';
import {mergeSessionSets} from '../sessionSets.js';
import {numberedSets,numberForWorkingRow,sessionSetRowCount,sessionSetTarget,canRemoveLastSetRow,parseSetDraft,upsertSessionSet,saveSetOnce,runSessionWrite,acceptSetTap} from '../sessionSets.js';
const set=(n,id=`set-${n}`,extra={})=>({id,set_number:n,completed:true,set_type:'normal',weight:20,reps:6,...extra});
describe('Essential session set entry',()=>{
 it('merges offline sets by ID across exercises without changing the saved rows', () => {
  const saved = {pe_a: [set(1)]};
  const queued = [
   {id:'set-1', payload:{exercise_name:'Old name'}},
   {id:'set-2', payload:{programme_exercise_id:'a', set_number:2}},
   {id:'set-2', payload:{programme_exercise_id:'a', set_number:2}},
   {id:'set-3', payload:{exercise_name:'Squat', set_number:1}},
  ];
  expect(mergeSessionSets(saved, queued)).toEqual({
   pe_a: [set(1), {...queued[1].payload, id:'set-2', _queued:true, completed:true, set_type:'normal'}],
   nm_Squat: [{...queued[3].payload, id:'set-3', _queued:true, completed:true, set_type:'normal'}],
  });
  expect(saved.pe_a).toEqual([set(1)]);
  expect(mergeSessionSets(saved, [])).toBe(saved);
 });
 it('keeps out-of-order completed sets in their original row',()=>{const rows=numberedSets([set(3),set(1)]);expect(rows.get(1).id).toBe('set-1');expect(rows.has(2)).toBe(false);expect(rows.get(3).id).toBe('set-3');});
 it('undoing the first row does not move or lock later rows',()=>{const rows=numberedSets([set(2),set(3)]);expect(rows.has(1)).toBe(false);expect(rows.get(2).id).toBe('set-2');expect(numberForWorkingRow(1,[set(2),set(3)])).toBe(1);});
 it('does not mistake a warmup or incomplete row for a completed working set',()=>{const data=[set(1,'warmup',{set_type:'warmup'}),set(2),set(3,'incomplete',{completed:false})];const rows=numberedSets(data);expect(rows.size).toBe(1);expect(rows.get(1).id).toBe('set-2');expect(numberForWorkingRow(2,data)).toBe(3);});
 it('allows removing empty rows down to one and adjusts the session target',()=>{
  expect(sessionSetRowCount(3,0,[])).toBe(3);expect(canRemoveLastSetRow(3,0,[])).toBe(true);
  expect(sessionSetRowCount(3,-2,[])).toBe(1);expect(canRemoveLastSetRow(3,-2,[])).toBe(false);
  expect(sessionSetTarget(3,-1,[set(1),set(2)])).toBe(2);expect(sessionSetTarget(3,2,[])).toBe(3);
 });
 it('never removes a saved or queued last row, including out-of-order and warmup sets',()=>{
  expect(canRemoveLastSetRow(3,0,[set(3)])).toBe(false);
  expect(canRemoveLastSetRow(3,0,[set(3,'pending',{_queued:true})])).toBe(false);
  expect(sessionSetRowCount(3,-2,[set(3)])).toBe(3);
  expect(canRemoveLastSetRow(3,0,[set(1,'warm',{set_type:'warmup'}),set(4)])).toBe(false);
  expect(canRemoveLastSetRow(3,0,[set(1)],true)).toBe(false);
  expect(canRemoveLastSetRow(3,0,[set(1)])).toBe(true);
 });
 it('supports a zero-weight bodyweight set and decimal kg including a decimal comma',()=>{expect(parseSetDraft({kg:'0',reps:'12',rir:2})).toEqual({weight:0,reps:12,rir:2});expect(parseSetDraft({kg:'22,5',reps:'10',rir:''})).toEqual({weight:22.5,reps:10,rir:null});expect(parseSetDraft({kg:'17.25',reps:'8'}).weight).toBe(17.25);});
 it('rejects blanks, truncated fractional reps, non-finite and out-of-range values before queuing',()=>{for(const [kg,reps] of [['','6'],['abc','6'],['-1','8'],['10000','8'],['20','6.9'],['20','1001'],['Infinity','10'],['2.345','10']])expect(()=>parseSetDraft({kg,reps})).toThrow();});
 it('does not regress an acknowledged row when a pending notification arrives late',()=>{const rows=[set(1)];expect(upsertSessionSet(rows,set(1,'set-1',{_queued:true}))).toBe(rows);const pending=[set(1,'set-1',{_queued:true})];expect(upsertSessionSet(pending,set(1))).toEqual([set(1)]);});
 it('deduplicates repeated acknowledgements and preserves other sets',()=>{expect(upsertSessionSet([set(1),set(2)],set(1,'set-1',{weight:25}))).toEqual([set(1,'set-1',{weight:25}),set(2)]);});
 it('double-tapping the same set creates only one in-flight save, while another row can save',async()=>{const locks=new Set();let release;const save=vi.fn(()=>new Promise(resolve=>{release=resolve;}));const one=saveSetOnce({locks,key:'exercise:0',save});expect(await saveSetOnce({locks,key:'exercise:0',save})).toBeNull();const other=vi.fn(async()=>true);expect(await saveSetOnce({locks,key:'exercise:1',save:other})).toBe(true);expect(save).toHaveBeenCalledTimes(1);release('durable');expect(await one).toBe('durable');expect(locks.size).toBe(0);});
 it('a device save failure releases only its row so the original inputs can be retried',async()=>{const locks=new Set();await expect(saveSetOnce({locks,key:'row',save:async()=>{throw Error('Storage full');}})).rejects.toThrow('Storage full');expect(locks.size).toBe(0);expect(await saveSetOnce({locks,key:'row',save:async()=>'saved'})).toBe('saved');});
 it('bounds a stalled correction even when the network operation ignores abort',async()=>{vi.useFakeTimers();try{let signal;const result=runSessionWrite(s=>{signal=s;return new Promise(()=>{});},12000);const assertion=expect(result).rejects.toThrow(/Connection interrupted/);await vi.advanceTimersByTimeAsync(12001);await assertion;expect(signal.aborted).toBe(true);}finally{vi.useRealTimers();}});
 it('a fast acknowledgement cannot turn a double tap into an unintended undo',()=>{const taps={};expect(acceptSetTap(taps,'row-1',0)).toBe(true);expect(acceptSetTap(taps,'row-1',100)).toBe(false);expect(acceptSetTap(taps,'row-2',100)).toBe(true);expect(acceptSetTap(taps,'row-1',701)).toBe(true);});
});
