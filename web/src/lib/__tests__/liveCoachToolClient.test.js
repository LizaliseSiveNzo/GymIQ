import {describe,it,expect,vi} from 'vitest';
import {executeLiveCoachTool} from '../liveCoachTools.js';

const request={name:'log_food',args:{name:'Eggs'},offset:-120,requestId:'f2b74c2c-0dc0-49db-80cc-0649da412341',directActions:true};
function client(response,rpcResponse={data:{status:'applied'},error:null}){return {functions:{invoke:vi.fn(async()=>response)},rpc:vi.fn(async()=>rpcResponse)};}

describe('Live coach action delivery',()=>{
 it('does not apply anything for account reads',async()=>{
  const c=client({data:{status:'ok',training:{sessions:2}},error:null});
  const result=await executeLiveCoachTool({...request,client:c,name:'get_training_data'});
  expect(result.type).toBe('account');expect(c.rpc).not.toHaveBeenCalled();
 });
 it('only reports an applied change when the database confirms it',async()=>{
  const c=client({data:{id:'draft-id',kind:'log_food',payload:{},status:'draft'},error:null});
  const result=await executeLiveCoachTool({...request,client:c});
  expect(result.data.status).toBe('applied');expect(c.rpc).toHaveBeenCalledWith('apply_coach_action',{p_id:'draft-id',p_discard:false});
  expect(c.functions.invoke.mock.calls[0][1].body.request_id).toBe(request.requestId);
 });
 it('keeps a failed change as a draft and provides the reason',async()=>{
  const c=client({data:{id:'draft-id',kind:'meal',payload:{},status:'draft'},error:null},{data:null,error:{message:'Finish or cancel your current session before changing programmes.'}});
  const result=await executeLiveCoachTool({...request,client:c});
  expect(result.data.status).toBe('draft');expect(result.applyError).toMatch(/Finish or cancel/);
 });
 it('requires review before replacing an entire workout programme',async()=>{
  const c=client({data:{id:'draft-id',kind:'workout',payload:{},status:'draft'},error:null});
  const result=await executeLiveCoachTool({...request,client:c,name:'draft_workout'});
  expect(result.data.status).toBe('draft');expect(c.rpc).not.toHaveBeenCalled();
 });
 it('does not apply older server drafts without the capability signal',async()=>{
  const c=client({data:{id:'draft-id',kind:'meal',payload:{},status:'draft'},error:null});
  const result=await executeLiveCoachTool({...request,client:c,directActions:false});
  expect(result.data.status).toBe('draft');expect(c.rpc).not.toHaveBeenCalled();
 });
 it('does not apply a proposal after the user ends the call',async()=>{
  let active=true;const c=client({data:{id:'draft-id',kind:'meal',payload:{},status:'draft'},error:null});
  c.functions.invoke=vi.fn(async()=>{active=false;return {data:{id:'draft-id',kind:'meal',payload:{},status:'draft'},error:null};});
  const result=await executeLiveCoachTool({...request,client:c,isActive:()=>active});
  expect(result.type).toBe('cancelled');expect(c.rpc).not.toHaveBeenCalled();
 });
 it('surfaces the useful validation error instead of the generic HTTP message',async()=>{
  const c=client({data:null,error:{message:'Edge Function returned a non-2xx status code',context:{clone:()=>({json:async()=>({error:'Use 1–4 sets.'})})}}});
  const result=await executeLiveCoachTool({...request,client:c});
  expect(result).toEqual({type:'error',message:'Use 1–4 sets.'});expect(c.rpc).not.toHaveBeenCalled();
 });
});

