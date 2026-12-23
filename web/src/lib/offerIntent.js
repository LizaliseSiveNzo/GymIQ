// An offer only chooses the next screen. Entitlements still come from membership.
export const membershipReview = '/more?upgrade=1#membership';

export function offerCampaign(ref) {
  if (ref === 'meta_za_free_bench02') return '/start/free';
  if (ref === 'meta_za_premium_rack02') return '/start/premium';
  return null;
}

export function authPath(upgrade, register = false) {
  const params = new URLSearchParams();
  if (register) params.set('mode', 'register');
  if (upgrade) params.set('intent', 'upgrade');
  return '/login' + (params.toString() ? '?' + params : '');
}

export function afterAuth(upgrade, resume = '/workout') {
  if (!upgrade) return resume;
  return resume + (resume.includes('?') ? '&' : '?') + 'intent=upgrade';
}

// Keep Google's existing allowed callback URL. Recover the choice only on
// an actual auth return in the same tab, even if Supabase uses the site root.
const pending = 'gymiq-review-premium';
export function rememberOffer(upgrade) {
  try {
    if (upgrade) sessionStorage.setItem(pending, String(Date.now()));
    else sessionStorage.removeItem(pending);
  } catch { /* Storage can be disabled. */ }
}

export function takeOffer() {
  try {
    const age = Date.now() - Number(sessionStorage.getItem(pending));
    sessionStorage.removeItem(pending);
    return age >= 0 && age < 30 * 60 * 1000;
  } catch { return false; }
}
