import {API_URL, PUBLIC_KEY} from './publicApi.js';

// The session marker stays on the device. Only fixed event and channel names leave it.
const CHANNELS = ['meta_ads', 'facebook', 'instagram', 'google', 'referral', 'direct'];
export function channelFor(search = '', referrer = '') {
  const params = new URLSearchParams(search);
  const source = params.get('utm_source')?.toLowerCase();
  const paid = /^(paid|paid_social|cpc|ppc)$/i.test(params.get('utm_medium'));
  if (params.get('ref')?.toLowerCase().startsWith('meta_') || (paid && /^(facebook|instagram|meta|fb|ig)$/.test(source))) return 'meta_ads';
  if (params.has('ref')) return 'referral';
  let host = '';
  try { host = new URL(referrer).hostname; } catch { /* No referrer */ }
  if (/^(instagram|ig)$/.test(source) || /(^|\.)instagram\.com$/.test(host)) return 'instagram';
  if (/^(facebook|fb|meta)$/.test(source) || /(^|\.)facebook\.com$/.test(host) || params.has('fbclid')) return 'facebook';
  if (source === 'google' || /(^|\.)google\.(com|co\.za)$/.test(host)) return 'google';
  return 'direct';
}

export function makeTracker(send) {
  const pending = new Set();
  const done = new Set();
  return async function track(step) {
    if (typeof document === 'undefined' || typeof location === 'undefined') return;
    if (globalThis.navigator?.globalPrivacyControl) return;
    const day = new Date(Date.now() + 7200000).toISOString().slice(0, 10);
    const key = 'gymiq-visit-' + day;
    const mark = key + '-' + step;
    if (pending.has(mark) || done.has(mark)) return;
    let channel = channelFor(location.search, document.referrer);
    try {
      if (sessionStorage.getItem(mark)) return;
      const saved = sessionStorage.getItem(key);
      if (CHANNELS.includes(saved)) channel = saved;
      else sessionStorage.setItem(key, channel);
    } catch { /* Storage may be unavailable in the ad browser. */ }
    pending.add(mark);
    try {
      await send(step, channel);
      done.add(mark);
      sessionStorage.setItem(mark,'1');
    } catch { /* A failed report must never block navigation or auth. */ }
    finally { pending.delete(mark); }
  };
}

// keepalive allows the Start free link to navigate immediately. No user JWT.
const report = makeTracker(async (step,channel) => {
  const response = await fetch(API_URL + '/rest/v1/rpc/count_acquisition',{
    method:'POST',keepalive:true,referrerPolicy:'no-referrer',credentials:'omit',
    headers:{apikey:PUBLIC_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({p_step:step,p_channel:channel}),
  });
  if (!response.ok) throw Error('Report unavailable');
});

// Count ordered progress from the first landing in this tab and SAST day.
// No tab identifier, visitor identifier or raw page address leaves the device.
export function entryStep(step, path, storage, day) {
  const key = 'gymiq-visit-' + day + '-entry';
  let entry = storage.getItem(key);
  if (!entry && step === 'landing') {
    entry = ({'/start/free':'free','/start/premium':'premium','/start/compare':'compare','/':'home'})[path.replace(/\/$/,'') || '/'];
    if (entry) storage.setItem(key,entry);
  }
  if (!['home','free','premium','compare'].includes(entry)) return;
  if (step === 'landing' || step === 'demo') return entry+'_'+step;
  if (step === 'cta') storage.setItem(key+'-cta','1');
  else if (step === 'register' && storage.getItem(key+'-cta')) storage.setItem(key+'-register','1');
  else if (['google','submit'].includes(step) && storage.getItem(key+'-register')) return entry+'_attempt';
  else return;
  return entry+'_'+step;
}

export function track(step) {
  if (globalThis.navigator?.globalPrivacyControl) return;
  try {
    const day = new Date(Date.now()+7200000).toISOString().slice(0,10);
    const matched = entryStep(step, location.pathname, sessionStorage, day);
    if (matched) void report(matched);
  } catch { /* Basic totals still work without tab storage. */ }
  return report(step);
}
