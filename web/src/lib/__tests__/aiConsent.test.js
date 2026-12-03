import {afterEach,describe,expect,it,vi} from 'vitest';

describe('AI sharing preference',()=>{
 afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});
 it('blocks AI sharing after opting out and permits it again on opt in',async()=>{
  const saved=new Map();vi.stubGlobal('localStorage',{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)});
  const {getAiConsent,setAiConsent,requireAiSharing}=await import('../aiConsent.js');
  expect(getAiConsent()).toBe(true);setAiConsent(false);expect(()=>requireAiSharing()).toThrow(/turned off/);
  expect(saved.get('gymiq_ai_consent')).toBe('0');setAiConsent(true);expect(()=>requireAiSharing()).not.toThrow();
 });
 it('keeps an opt out for this app session if browser storage is blocked',async()=>{
  vi.stubGlobal('localStorage',{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}});
  const {setAiConsent,requireAiSharing}=await import('../aiConsent.js');setAiConsent(false);expect(()=>requireAiSharing()).toThrow(/turned off/);
 });
});
