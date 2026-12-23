import {afterEach,describe,expect,it,vi} from 'vitest';
import {channelFor,makeTracker} from '../acquisition.js';
import {captureReferral} from '../referrals.js';
import {embeddedBrowser,googleOptions,googleNeedsConsent,googleAvailable} from '../googleAuth.js';

function setup(search='?ref=meta_demo') {
  const values = new Map();
  vi.stubGlobal('sessionStorage',{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)});
  vi.stubGlobal('location',{search});
  vi.stubGlobal('document',{referrer:''});
}
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

describe('signup attribution',()=>{
  it('distinguishes tagged ad links, organic referrals and direct visits',()=>{
    expect(channelFor('?utm_source=ig&utm_medium=paid_social')).toBe('meta_ads');
    expect(channelFor('?ref=meta_video')).toBe('meta_ads');
    expect(channelFor('?fbclid=discard')).toBe('facebook');
    expect(channelFor('', 'https://m.facebook.com/p')).toBe('facebook');
    expect(channelFor('', 'https://l.instagram.com/')).toBe('instagram');
    expect(channelFor('', 'https://fakefacebook.com/')).toBe('direct');
    expect(channelFor('?ref=gym01')).toBe('referral');
    expect(channelFor('?q=unrelated')).toBe('direct');
  });
  it('saves the campaign code without retaining click identifiers',()=>{
    setup('?ref=meta_video&fbclid=discard');
    expect(captureReferral(location,sessionStorage)).toBe('meta_video');
    expect(sessionStorage.getItem('gymiq_referral_v1')).not.toContain('discard');
  });
  it('deduplicates within a South African day across loads while retaining the channel',async()=>{
    setup();
    vi.useFakeTimers().setSystemTime(new Date('2026-12-22T21:59Z'));
    const send=vi.fn();
    const track=makeTracker(send);
    await Promise.all([track('landing'),track('landing')]);
    location.search='';
    await makeTracker(send)('landing');
    await makeTracker(send)('register');
    expect(send.mock.calls).toEqual([['landing','meta_ads'],['register','meta_ads']]);
    vi.setSystemTime(new Date('2026-12-22T22:00Z'));
    await track('landing');
    expect(send).toHaveBeenLastCalledWith('landing','direct');
  });
  it('retries failures without disrupting navigation or requiring storage',async()=>{
    setup();
    vi.stubGlobal('sessionStorage',null);
    const send=vi.fn().mockRejectedValueOnce(Error('offline'));
    const track=makeTracker(send);
    await track('cta');await track('cta');await track('cta');
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('Google sign-in',()=>{
  it('requires an explicitly configured provider',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce({ok:false})
      .mockResolvedValueOnce({ok:true,json:async()=>({external:{google:true}})}));
    expect(await googleAvailable()).toBe(false);
    expect(await googleAvailable()).toBe(true);
  });
  it('keeps in-app browsers out of the OAuth flow and returns to a fixed route',()=>{
    for(const agent of ['FBAN/FBIOS','Instagram 456','Android; wv)']) expect(embeddedBrowser(agent)).toBe(true);
    expect(embeddedBrowser('Chrome Mobile Safari')).toBe(false);
    expect(googleOptions('https://www.gym-iq.co.za').options.redirectTo).toBe('https://www.gym-iq.co.za/workout');
  });
  it('requires new Google users to agree before onboarding and preserves existing accounts',()=>{
    const session={user:{app_metadata:{provider:'google'}}};
    expect(googleNeedsConsent(session,{})).toBe(true);
    expect(googleNeedsConsent(session,{consent_accepted_at:'today'})).toBe(false);
    expect(googleNeedsConsent({user:{app_metadata:{provider:'email'}}},{})).toBe(false);
  });
});
