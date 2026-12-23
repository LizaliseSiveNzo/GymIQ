// Off until the owner has confirmed event eligibility for the Meta dataset.
// Never copy a click ID into a profile, referral, redirect URL or analytics.
const key = 'gymiq-optional-ad-measurement';
export const measurementEnabled = import.meta.env?.VITE_META_REGISTRATION === 'true';
export function adClick(search) {
  const id = new URLSearchParams(search).get('fbclid');
  return id && /^[A-Za-z0-9_-]{8,500}$/.test(id) ? id : null;
}

export function forgetClick() {
  try { sessionStorage.removeItem(key); } catch { /* No persistent fallback. */ }
}

export function rememberClick(id,at) {
  if (!measurementEnabled) return false;
  try {
    sessionStorage.setItem(key,JSON.stringify({id,at}));
    return true;
  } catch { return false; }
}

let sending = false;
export async function reportConfirmedSignup(user,client) {
  if (!measurementEnabled || sending || !user?.email_confirmed_at) return;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const {id,at} = JSON.parse(raw);
    if (globalThis.navigator?.globalPrivacyControl || !Number.isSafeInteger(at) || Date.now()-at>86400000 || Date.parse(user.created_at)<at) {
      forgetClick();
      return;
    }
    sending = true;
    const {data,error} = await client.functions.invoke('registration-event',{
      body:{click:id,at,consent:'ad-measurement-v1'},
    });
    if (!error && data?.ok && sessionStorage.getItem(key)===raw) forgetClick();
  } catch { /* Optional reporting must never block access. */ }
  finally {sending=false;}
}
