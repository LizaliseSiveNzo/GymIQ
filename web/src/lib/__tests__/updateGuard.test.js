import {describe,it,expect,vi} from 'vitest';
import {withSaveGuard,withUpdateGuard,UPDATE_LOCK} from '../updateGuard.js';
describe('update guard',()=>{
 it('defers an update while a delayed save is holding the shared lock',async()=>{
  let busy=false,finish;const gate=new Promise(r=>{finish=r});
  const locks={request:async(name,options,callback)=>{expect(name).toBe(UPDATE_LOCK);if(options.mode==='shared'){busy=true;try{return await callback({name})}finally{busy=false}}return callback(busy?null:{name})}};
  const save=withSaveGuard(()=>gate,locks),activate=vi.fn();
  expect((await withUpdateGuard(activate,locks)).status).toBe('busy');expect(activate).not.toHaveBeenCalled();
  finish();await save;expect((await withUpdateGuard(activate,locks)).status).toBe('complete');expect(activate).toHaveBeenCalledOnce();
 });
 it('does not activate when the browser cannot coordinate tabs',async()=>{const activate=vi.fn();expect((await withUpdateGuard(activate,{})).status).toBe('unsupported');expect(activate).not.toHaveBeenCalled()});
});
