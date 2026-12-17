import {describe,expect,it,vi} from 'vitest';
import {appleGuideUrl,appleInstallMode,watchAppleResume} from '../appleInstall.js';
import {readFileSync} from 'node:fs';

const ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const safari={userAgent:ua};
describe('iPhone Home Screen setup',()=>{
  it('distinguishes Safari from embedded browsers and iPad desktop browsing',()=>{
    expect(appleInstallMode(safari,{})).toBe('safari');
    expect(appleInstallMode({userAgent:ua.replace('Version/18.0','CriOS/126')},{})).toBe('browser');
    expect(appleInstallMode({userAgent:ua+' Instagram'},{})).toBe('browser');
    expect(appleInstallMode({userAgent:ua.split('Version')[0]},{})).toBe('browser');
    const mac={platform:'MacIntel',userAgent:ua.replace('iPhone; CPU iPhone','Macintosh')};
    expect(appleInstallMode({...mac,maxTouchPoints:5},{})).toBe('safari');
    expect(appleInstallMode(mac,{})).toBe('other');
    expect(appleInstallMode({userAgent:'Mozilla/5.0 (Linux; Android) Safari/605.1'},{})).toBe('other');
    expect(appleInstallMode(null,null)).toBe('other');
  });
  it('hides installation prompts in both standalone modes',()=>{
    expect(appleInstallMode({...safari,standalone:true},{})).toBe('installed');
    expect(appleInstallMode(safari,{matchMedia:q=>({matches:q==='(display-mode: standalone)'})})).toBe('installed');
  });
  it('uses a public guide and launches into the protected workout screen',()=>{
    const manifest=JSON.parse(readFileSync(new URL('../../../public/manifest.webmanifest',import.meta.url)));
    expect(appleGuideUrl).toBe('https://www.gym-iq.co.za/?install=iphone');
    expect(manifest).toMatchObject({display:'standalone',scope:'/',start_url:'/workout'});
  });
  it('rechecks sync after suspension and back-forward cache restore, with cleanup',()=>{
    const doc=new EventTarget(),win=new EventTarget(),refresh=vi.fn();
    const stop=watchAppleResume(refresh,doc,win);
    doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('pageshow'));
    expect(refresh).not.toHaveBeenCalled();
    doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
    expect(refresh).toHaveBeenCalledTimes(2);
    stop();
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
