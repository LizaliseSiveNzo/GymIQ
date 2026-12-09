import {describe,expect,it,vi} from 'vitest';
import {activateWaitingUpdate,watchForUpdates,UPDATE_EVENT} from '../offlineApp.js';

describe('app updates',()=>{
 it('checks on startup and foreground, announcing a waiting update without reloading',async()=>{
  const doc=new EventTarget();doc.visibilityState='visible';
  const win=new EventTarget();win.setInterval=vi.fn(()=>42);win.clearInterval=vi.fn();
  const nav={onLine:true,serviceWorker:{controller:{}}};
  const registration=new EventTarget();registration.update=vi.fn(async()=>{});registration.waiting={};
  const announced=vi.fn();win.addEventListener(UPDATE_EVENT,announced);
  const cleanup=watchForUpdates(registration,{doc,win,nav});
  await Promise.resolve();
  expect(registration.update).toHaveBeenCalledOnce();expect(announced).toHaveBeenCalled();
  doc.visibilityState='hidden';doc.dispatchEvent(new Event('visibilitychange'));expect(registration.update).toHaveBeenCalledOnce();
  cleanup();expect(win.clearInterval).toHaveBeenCalledWith(42);
 });
 it('only activates a waiting worker when the user requests it',async()=>{
  const postMessage=vi.fn();const sw={getRegistration:async()=>({waiting:{postMessage}})};
  expect(await activateWaitingUpdate(sw)).toBe(true);expect(postMessage).toHaveBeenCalledWith({type:'GYMIQ_RECOVER_SCREEN'});
  expect(await activateWaitingUpdate({getRegistration:async()=>({})})).toBe(false);
 });
});
