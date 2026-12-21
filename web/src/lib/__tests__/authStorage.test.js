import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {createAuthStorage,hasAuthCallback} from '../authStorage.js';

function store(){
  const items=new Map();
  return {getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
}
const blocked=()=>{throw Error('storage unavailable');};
beforeEach(()=>{
  vi.stubGlobal('localStorage',store());
  vi.stubGlobal('sessionStorage',store());
});
afterEach(()=>vi.unstubAllGlobals());

it('reads a tab session even when the in-app browser rejects local storage',()=>{
  localStorage.getItem=blocked;
  sessionStorage.setItem('login','tab');
  expect(createAuthStorage().getItem('login')).toBe('tab');
});
it('uses a verified tab write if the persistent store silently discards a new login',()=>{
  localStorage.setItem=()=>{};
  const storage=createAuthStorage();
  storage.setItem('login','confirmed');
  expect(sessionStorage.getItem('login')).toBe('confirmed');
  expect(storage.getItem('login')).toBe('confirmed');
});
it('does not put a tab-only login in local storage when tab writes fail',()=>{
  const storage=createAuthStorage();
  storage.setRemember(false);
  sessionStorage.setItem=blocked;
  storage.setItem('login','in-page');
  expect(storage.getItem('login')).toBe('in-page');
  expect(localStorage.getItem('login')).toBeNull();
  expect(createAuthStorage().getItem('login')).toBeNull();
  storage.removeItem('login');
  expect(storage.getItem('login')).toBeNull();
});
it('keeps a successful write even if cleanup of the other store is blocked',()=>{
  const storage=createAuthStorage();
  sessionStorage.removeItem=blocked;
  storage.setItem('login','local');
  expect(storage.getItem('login')).toBe('local');
  storage.removeItem('login');
  expect(storage.getItem('login')).toBeNull();
});
it('retains no backup of a successfully saved session after removal',()=>{
  const storage=createAuthStorage();
  storage.setItem('login','local');
  localStorage.removeItem('login');
  expect(storage.getItem('login')).toBeNull();
});
it('waits for the SDK on an email return even when a different account was previously cached',()=>{
  expect(hasAuthCallback({hash:'#type=signup&access_token=fixture'})).toBe(true);
  expect(hasAuthCallback({hash:'#access_token=fixture&type=recovery'})).toBe(true);
  expect(hasAuthCallback({search:'?code=fixture'})).toBe(true);
  expect(hasAuthCallback({hash:'#gh1=health'})).toBe(false);
});
