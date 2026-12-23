import {API_URL, PUBLIC_KEY} from './publicApi.js';

export function embeddedBrowser(agent) {
  return /FBAN|FBAV|Instagram|\bwv\b|GymIQAndroid/i.test(agent);
}

export async function googleAvailable(signal) {
  const r = await fetch(API_URL + '/auth/v1/settings',{
    signal,headers:{apikey:PUBLIC_KEY},referrerPolicy:'no-referrer',
  });
  return r.ok && (await r.json()).external?.google === true;
}

export function googleNeedsConsent(session,profile) {
  return session?.user?.app_metadata?.provider === 'google' && !profile?.consent_accepted_at;
}

export function googleOptions(origin) {
  return {provider:'google',options:{redirectTo:origin+'/workout'}};
}
