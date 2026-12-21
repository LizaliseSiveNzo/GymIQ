import {describe, it, expect} from 'vitest';
import {DISCLAIMER_VERSION, dobError, latestDob, onboardingComplete, saToday} from './eligibility.js';
import {profileSnapshot} from '../lib/deviceCache.js';

describe('onboarding dates in South Africa', () => {
  it('unlocks at South African midnight regardless of the browser time zone', () => {
    const before = saToday(new Date('2026-12-20T21:59:59.999Z'));
    const after = saToday(new Date('2026-12-20T22:00:00Z'));
    expect(before).toBe('2026-12-20');
    expect(after).toBe('2026-12-21');
    expect(dobError('2008-12-21', before)).toMatch(/18 years/);
    expect(dobError('2008-12-21', after)).toBe('');
    expect(dobError('2008-12-22', after)).toMatch(/18 years/);
  });
  it('keeps leap day cutoffs consistent with the database', () => {
    expect(latestDob('2024-02-29')).toBe('2006-02-28');
    expect(dobError('2006-03-01', '2024-02-29')).toMatch(/18/);
    expect(dobError('2008-02-29', '2026-02-28')).toMatch(/18/);
    expect(dobError('2008-02-29', '2026-03-01')).toBe('');
  });
  it.each([['',/Enter your/],['1900-12-31',/valid/],['2026-12-31',/future/],
    ['2001-02-29',/valid/],['2000-04-31',/valid/],['bad',/valid/],['2008-12-22',/18/]])(
    'gives a specific reason for %s', (value,reason)=>expect(dobError(value,'2026-12-21')).toMatch(reason));
});

describe('setup completion and minimal offline snapshots', () => {
  const done={id:'fixture', dob:'1990-02-01', disclaimer_version:DISCLAIMER_VERSION,
    disclaimer_accepted_at:'2026-12-21', onboarded_at:'2026-12-21'};
  it.each([{dob:null},{dob:'2999-01-01'},{disclaimer_version:'old'},
    {disclaimer_accepted_at:null},{onboarded_at:null}])('repairs incomplete setup %j',patch=>{
    const profile={...done,...patch};
    expect(onboardingComplete(profile)).toBe(false);
    expect(onboardingComplete(profileSnapshot(profile))).toBe(false);
  });
  it('keeps a completed profile open offline without saving birth dates',()=>{
    const snapshot=profileSnapshot(done);
    expect(snapshot).not.toHaveProperty('dob');
    expect(snapshot).not.toHaveProperty('disclaimer_accepted_at');
    expect(onboardingComplete(snapshot)).toBe(true);
    expect(onboardingComplete(done)).toBe(true);
  });
});
