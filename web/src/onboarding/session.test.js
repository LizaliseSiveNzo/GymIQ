import {afterEach,expect,it,vi} from 'vitest';
import {setupSession,setupMessage,SetupSignInRequired} from './session.js';
import {rememberSetup,interruptedSetup,discardSetup} from './interruptedSetup.js';

const original={user:{id:'one'},access_token:'before',refresh_token:'fixture'};
const updated={...original,access_token:'after'};
const other={...updated,user:{id:'two'}};
const ok={error:null,data:{id:'one'}};
const denied=()=>({status:401,error:{code:'42501',message:'permission denied for table users'}});
function fixture(){
  const state={active:original,stored:original};
  const auth={
    getSession:vi.fn(async()=>({data:{session:state.stored}})),
    refreshSession:vi.fn(async()=>{
      state.active=state.stored=updated;
      return {data:{session:updated}};
    }),
  };
  const gate=setupSession(auth,'one',()=>state.active);
  return {state,auth,gate};
}
afterEach(()=>{discardSetup();vi.useRealTimers();});
it('saves directly when the session is healthy',async()=>{
  const {auth,gate}=fixture();
  expect(await gate.run(()=>ok)).toBe(ok);
  expect(auth.refreshSession).not.toHaveBeenCalled();
});
it('repairs a lost browser session before the first write',async()=>{
  const {state,auth,gate}=fixture();
  state.stored=null;
  await gate.run(()=>{expect(state.stored).toBe(updated);return ok;});
  expect(auth.refreshSession).toHaveBeenCalledTimes(1);
});
it('shares a single refresh across a resume event and a concurrent save',async()=>{
  const {state,auth,gate}=fixture();
  state.stored=null;
  await Promise.all([gate.ensure(),gate.run(()=>ok)]);
  expect(auth.refreshSession).toHaveBeenCalledTimes(1);
});
it('replays only the rejected operation once after a 401',async()=>{
  const {auth,gate}=fixture();
  const write=vi.fn().mockResolvedValueOnce(denied()).mockResolvedValueOnce(ok);
  expect(await gate.run(write)).toBe(ok);
  expect(write).toHaveBeenCalledTimes(2);
  expect(auth.refreshSession).toHaveBeenCalledTimes(1);
});
it('uses an already rotated session without a second refresh',async()=>{
  const {state,auth,gate}=fixture();
  const write=vi.fn().mockImplementationOnce(()=>{state.active=state.stored=updated;return denied();}).mockResolvedValueOnce(ok);
  expect(await gate.run(write)).toBe(ok);
  expect(auth.refreshSession).not.toHaveBeenCalled();
});
it('stops after one rejected replay',async()=>{
  const {auth,gate}=fixture();
  const write=vi.fn(denied);
  await expect(gate.run(write)).rejects.toThrow(SetupSignInRequired);
  expect(write).toHaveBeenCalledTimes(2);
  expect(auth.refreshSession).toHaveBeenCalledTimes(1);
});
it.each([403,409,429,500,0])('does not replay status %d or expose internal errors',async status=>{
  const {auth,gate}=fixture();
  const write=vi.fn(()=>({...denied(),status}));
  const error=await gate.run(write).catch(e=>e);
  expect(setupMessage(error)).not.toMatch(/users|permission denied/);
  expect(write).toHaveBeenCalledTimes(1);
  expect(auth.refreshSession).not.toHaveBeenCalled();
});
it('does not replay an ambiguous network failure',async()=>{
  const {gate}=fixture();
  const write=vi.fn(()=>{throw TypeError('offline');});
  await expect(gate.run(write)).rejects.toThrow('offline');
  expect(write).toHaveBeenCalledTimes(1);
});
it.each([null,other])('stops if the active account disappears or changes',async active=>{
  const {auth,state,gate}=fixture();
  state.active=active;
  const write=vi.fn();
  await expect(gate.run(write)).rejects.toThrow(SetupSignInRequired);
  expect(auth.refreshSession).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});
it('never uses a different account from storage',async()=>{
  const {state,gate}=fixture();
  state.stored=other;
  const write=vi.fn();
  await expect(gate.run(write)).rejects.toThrow(SetupSignInRequired);
  expect(write).not.toHaveBeenCalled();
});
it('does not replay if refresh returns another user',async()=>{
  const {auth,gate}=fixture();
  auth.refreshSession.mockResolvedValueOnce({data:{session:other}});
  const write=vi.fn(denied);
  await expect(gate.run(write)).rejects.toThrow(SetupSignInRequired);
  expect(write).toHaveBeenCalledTimes(1);
});
it('preserves choices only in the same tab for the same user without restoring consent',()=>{
  rememberSetup('one',{step:2,form:{goal:'fat_loss',disclaimer_agreed:true}});
  expect(interruptedSetup('one')).toEqual({step:2,form:{goal:'fat_loss',disclaimer_agreed:false}});
  expect(interruptedSetup('two')).toBeNull();
  expect(interruptedSetup('one')).toBeNull();
});
it('discards interrupted setup on timeout or explicit logout',()=>{
  vi.useFakeTimers();
  rememberSetup('one',{form:{}});
  vi.advanceTimersByTime(1800001);
  expect(interruptedSetup('one')).toBeNull();
  rememberSetup('one',{form:{}});
  discardSetup();
  expect(interruptedSetup('one')).toBeNull();
});

it('handles a rejected refresh without attempting any anonymous save',async()=>{
  const {state,auth,gate}=fixture();
  state.stored=null;
  auth.refreshSession.mockResolvedValue({error:{status:400},data:{session:null}});
  const write=vi.fn();
  await expect(gate.run(write)).rejects.toThrow(SetupSignInRequired);
  expect(write).not.toHaveBeenCalled();
});
it('preserves transient network errors without asking the user to sign in',async()=>{
  const {auth,gate}=fixture();
  auth.getSession.mockResolvedValue({error:{name:'AuthRetryableFetchError'},data:{session:null}});
  const write=vi.fn();
  await expect(gate.run(write)).rejects.toMatchObject({name:'AuthRetryableFetchError'});
  expect(auth.refreshSession).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});
it('retries an expired-token programme RPC with the same request ID',async()=>{
  const {gate}=fixture();
  const save=vi.fn().mockRejectedValueOnce({code:'PGRST301'}).mockResolvedValueOnce('programme');
  expect(await gate.run(()=>save('same-request'))).toBe('programme');
  expect(save.mock.calls).toEqual([['same-request'],['same-request']]);
});
