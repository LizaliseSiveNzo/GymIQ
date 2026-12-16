import {it,expect,vi} from 'vitest';
import {pilotMode,pilotWindow,pilotLibrary,liveContext} from '../../../../supabase/functions/_shared/livePilot.js';
import {COACH_TOOLS} from '../../../../supabase/functions/_shared/coach.js';
import {LIVE_ACCOUNT_TOOLS} from '../../../../supabase/functions/_shared/liveCoachTools.js';
import {toolsForLiveContext} from '../liveWorkoutTools.js';
import {focusedTools,catalogueMatches,recordExcerpt,routePilotCall} from '../liveFocus.js';
import {beginPilot,recordTurn,finishPilot,hearVoice,firstAudio,shouldRenew,consumeStandard,nextMode,usd} from '../liveCallStats.js';

it('requires a verified owner identity, grant, protocol and unlimited lease',async()=>{
 const db={from:vi.fn()};
 expect(await pilotMode(db,'other',{live_pilot_version:1,compare_standard:true})).toBeNull();
 expect(db.from).not.toHaveBeenCalled();
 const digest=vi.spyOn(crypto.subtle,'digest').mockResolvedValue(Uint8Array.from('c7f929b365b871fb686eace606de1b49e978f8ee8854c73b3cba42b3ca025113'.match(/../g),v=>parseInt(v,16)).buffer);
 try{
  db.from.mockReturnValue(db);db.select=()=>db;db.eq=()=>db;
  db.maybeSingle=async()=>({data:{enabled:false}});
  expect(await pilotMode(db,'owner',{live_pilot_version:1})).toBeNull();
  db.maybeSingle=async()=>({data:{enabled:true}});
  expect(await pilotMode(db,'owner',{})).toBeNull();
  expect(await pilotMode(db,'owner',{live_pilot_version:1})).toBe('focused');
  expect(await pilotMode(db,'owner',{live_pilot_version:1,compare_standard:true})).toBe('standard');
 }finally{digest.mockRestore();}
 const lease={lease_id:'test',unlimited:true,expires_at:'unchanged'};
 expect(pilotWindow('focused',{...lease,unlimited:false},0)).toBeNull();
 expect(pilotWindow(null,lease,0)).toBeNull();
 expect(Date.parse(pilotWindow('focused',lease,0).expires_at)).toBe(300000);
 expect(lease.expires_at).toBe('unchanged');
});
it('searches local catalogues and preserves allergen flags',()=>{
 const library=pilotLibrary({exercises:[{id:2,name:'Bench press'}],foods:[{id:'milk',name:'Milk',allergens:['dairy']}],kitchen:{pantry:['milk']},diet:'regular',excludes:['dairy']});
 expect(catalogueMatches(library,{kind:'foods',terms:['milk']}).matches[0].suitable).toBe(false);
 expect(catalogueMatches(library,{kind:'exercises',terms:['bench']}).matches.map(m=>m.id)).toEqual([2]);
 expect(catalogueMatches(library,{kind:'foods',terms:['rice']}).matches).toHaveLength(0);
});
it('keeps session actions separate and routes edits through existing checks',()=>{
 const tools=[{functionDeclarations:[...COACH_TOOLS,...LIVE_ACCOUNT_TOOLS].map(t=>t.function)}];
 const names=w=>focusedTools(toolsForLiveContext(tools,w))[0].functionDeclarations.map(f=>f.name);
 expect(names(false)).toContain('edit_exercise');
 expect(names(true)).not.toContain('edit_exercise');
 expect(names(true)).toContain('edit_session_workout');
 expect(names(false)).toContain('search_catalogue');
 expect(routePilotCall({name:'edit_exercise'},{action:'remove'},true)).toBeNull();
 expect(routePilotCall({name:'edit_exercise'},{action:'remove',programme_exercise_id:'id'},false)).toEqual({name:'remove_workout_exercise',args:{programme_exercise_id:'id'}});
 expect(routePilotCall({name:'read_records'},{area:'__proto__'})).toBeNull();
});
it('limits training lookups while retaining programme IDs',()=>{
 const d={current_programme:{id:'pid',days:[]},training:{exercises:[{exercise:'Bench press'},{exercise:'Squat'}]}};
 const result=recordExcerpt(d,{area:'training',query:'bench'});
 expect(result.programme.id).toBe('pid');
 expect(result.selected_history).toEqual([{exercise:'Bench press'}]);
 expect(recordExcerpt(d,{area:'training'}).selected_history).toEqual([]);
});
it('delays handoff during speech or playback with a hard expiry bound',()=>{
 const c=beginPilot('focused','abc','',[],0);
 expect(shouldRenew(c,16000,true,false,4000)).toBe(false);
 expect(shouldRenew(c,12000,true,true,4000)).toBe(false);
 expect(shouldRenew(c,12000,false,false,4000)).toBe(false);
 expect(shouldRenew(c,12000,true,false,4000)).toBe(true);
 hearVoice(c,4300);
 expect(shouldRenew(c,9000,true,false,4400)).toBe(false);
 expect(shouldRenew(c,2000,false,true,6000)).toBe(true);
});
it('reconciles partial usage, reply delay, and per-account comparisons',()=>{
 const c=beginPilot('focused','abc','',[],100);
 hearVoice(c,300);firstAudio(c,50,1000);firstAudio(c,200,1300);
 const counts={input_text:397577,input_audio:15115,input_video:74403,output_text:1116,output_audio:1376};
 expect(usd(counts)).toBeCloseTo(.43946475,7);
 recordTurn(c,{counts,incomplete:true},2000);
 recordTurn(c,null,2300);
 const r=finishPilot(c,2600);
 expect(r.delay).toBe(750);expect(r.partial).toBe(true);expect(r.reported).toBe(1);
 expect(finishPilot(beginPilot('standard','other','',[])).prior).toBeNull();
 nextMode('abc',true);expect(consumeStandard('abc')).toBe(true);expect(consumeStandard('abc')).toBe(false);
});

it('enables focused context for members without unlocking owner reports or extending a single metered lease',()=>{
 const lease={lease_id:'test',expires_at:'unchanged',unlimited:false};
 const body={focused_version:1,compare_standard:true,diagnostics:true};
 expect(liveContext(null,body,lease,0)).toEqual({mode:'focused',expires_at:'unchanged',diagnostics:false});
 expect(liveContext(null,body,{...lease,unlimited:true},0).diagnostics).toBe(false);
 expect(liveContext(null,{},lease,0)).toBeNull();
 expect(liveContext(null,body,{},0)).toBeNull();
 expect(liveContext('focused',body,{...lease,unlimited:true},0)).toMatchObject({diagnostics:true,expires_at:new Date(300000).toISOString()});
});
