import {afterEach, describe, expect, it, vi} from 'vitest';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import PlanPage from '../../pages/PlanPage.jsx';
import {afterAuth, authPath, offerCampaign, rememberOffer, takeOffer} from '../offerIntent.js';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('plan selection', () => {
  it('only routes the two matching campaign codes', () => {
    expect(offerCampaign('meta_za_free_bench02')).toBe('/start/free');
    expect(offerCampaign('meta_za_premium_rack02')).toBe('/start/premium');
    for (const other of [null,'meta_other','https://example.com']) expect(offerCampaign(other)).toBeNull();
  });

  it('retains explicit intent on both tabs and during programme recovery', () => {
    expect(authPath(false,true)).toBe('/login?mode=register');
    expect(authPath(true,true)).toBe('/login?mode=register&intent=upgrade');
    expect(authPath(true)).toBe('/login?intent=upgrade');
    expect(afterAuth(true,'/onboarding?new=1')).toBe('/onboarding?new=1&intent=upgrade');
    expect(afterAuth(false)).toBe('/workout');
  });

  it('consumes the pending Google selection once, expires it and clears it on a free attempt', () => {
    const data = new Map();
    vi.stubGlobal('sessionStorage', {
      getItem:key=>data.get(key) ?? null, setItem:(k,v)=>data.set(k,v), removeItem:k=>data.delete(k),
    });
    vi.useFakeTimers();
    rememberOffer(true);
    expect(takeOffer()).toBe(true);
    expect(takeOffer()).toBe(false);
    rememberOffer(true);
    vi.advanceTimersByTime(31*60*1000);
    expect(takeOffer()).toBe(false);
    rememberOffer(true);
    rememberOffer(false);
    expect(takeOffer()).toBe(false);
  });

  it('renders the demos without requesting devices, checkout or account data', () => {
    const page = variant => renderToStaticMarkup(React.createElement(PlanPage,{variant}));
    expect(page('free')).toContain('Log set');
    expect(page('free')).not.toContain('Confirm swap');
    expect(page('premium')).toContain('Confirm swap');
    expect(page('premium')).not.toContain('Log set');
    const both = page('compare');
    expect(both).toContain('No card needed');
    expect(both).toContain('R100 for 30 days');
    expect(both).toContain('20 Live Coach minutes per calendar month');
    expect(both).not.toContain('yoco.com');
  });
});
