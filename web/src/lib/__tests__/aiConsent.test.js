import {afterEach,describe,expect,it,vi} from 'vitest';
const account=vi.hoisted(()=>({id:'user-a'}));
vi.mock('../supabaseClient.js',()=>({storedSession:()=>account.id?{user:{id:account.id}}:null}));

describe('AI sharing preferences',()=>{
 afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();account.id='user-a';});
 it('defaults to off, ignores legacy default-on choices and scopes approval to each account and feature',async()=>{
  const saved=new Map([['gymiq_ai_consent','1']]);vi.stubGlobal('localStorage',{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)});
  const {getAiConsent,hasAiConsent,grantAiConsent,setAiConsent}=await import('../aiConsent.js');
  expect(getAiConsent()).toBe(false);expect(hasAiConsent('photo')).toBe(false);
  expect(grantAiConsent('photo')).toBe(true);expect(hasAiConsent('photo')).toBe(true);expect(hasAiConsent('liveAudio')).toBe(false);
  account.id='user-b';expect(getAiConsent()).toBe(false);expect(hasAiConsent('photo')).toBe(false);
  account.id='user-a';setAiConsent(false);expect(hasAiConsent('photo')).toBe(false);setAiConsent(true);expect(hasAiConsent('photo')).toBe(false);
 });
 it('fails closed without an account and retains revocation if storage is blocked',async()=>{
  vi.stubGlobal('localStorage',{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}});
  const {getAiConsent,hasAiConsent,grantAiConsent,setAiConsent,requireAiSharing}=await import('../aiConsent.js');
  expect(getAiConsent()).toBe(false);grantAiConsent('liveAudio');expect(hasAiConsent('liveAudio')).toBe(true);
  setAiConsent(false);expect(()=>requireAiSharing('liveAudio')).toThrow();
  account.id=null;expect(grantAiConsent('photo')).toBe(false);expect(getAiConsent()).toBe(false);
 });
 it('requires separate consent for photos and only resolves a request after a decision',async()=>{
  const saved=new Map();vi.stubGlobal('localStorage',{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)});
  const browser=new EventTarget();vi.stubGlobal('window',browser);
  vi.stubGlobal('CustomEvent',class extends Event{constructor(type,options){super(type);this.detail=options.detail;}});
  const {requestAiConsent,finishAiConsent,hasAiConsent}=await import('../aiConsent.js');
  let observed='';browser.addEventListener('gymiq-ai-consent-request',e=>{observed=e.detail.scope;});
  const denied=requestAiConsent('photo');expect(observed).toBe('photo');expect(hasAiConsent('photo')).toBe(false);finishAiConsent(false);expect(await denied).toBe(false);
  const accepted=requestAiConsent('photo');finishAiConsent(true);expect(await accepted).toBe(true);expect(hasAiConsent('photo')).toBe(true);expect(hasAiConsent('liveCamera')).toBe(false);
 });
 it('does not transfer a pending consent choice to a different account',async()=>{
  const saved=new Map();vi.stubGlobal('localStorage',{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)});
  vi.stubGlobal('window',new EventTarget());vi.stubGlobal('CustomEvent',class extends Event{constructor(type,options){super(type);this.detail=options.detail;}});
  const {requestAiConsent,finishAiConsent,hasAiConsent}=await import('../aiConsent.js');
  const request=requestAiConsent('liveAudio');account.id='user-b';finishAiConsent(true);
  expect(await request).toBe(false);expect(hasAiConsent('liveAudio')).toBe(false);
 });
});
