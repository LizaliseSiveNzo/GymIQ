import {hasPremium} from './premium.js';

export function paymentReturn(value) {
  return ['processing','cancelled','failed'].includes(value) ? value : null;
}

// A redirect is only a hint. For renewals, existing paid access alone
// cannot tell us whether the latest purchase has extended it.
export function reviewStatus(member, payment, previousExpiry, fresh) {
  const active = hasPremium(member);
  const paid = active && member.kind === 'paid';
  const extended = paid && (!previousExpiry || Date.parse(member.expires_at) > Date.parse(previousExpiry));
  const pending = payment === 'processing' && !(fresh && extended);
  return {active, paid, pending, canPay:fresh && !!member && !pending && member.kind !== 'owner'};
}

export function checkoutAttempt(userId, value) {
  const key = 'gymiq-checkout-' + userId;
  try {
    if (value) sessionStorage.setItem(key,JSON.stringify(value));
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved && Date.now() - saved.at < 86400000) return saved;
  } catch { /* The server still determines access when storage is unavailable. */ }
  return null;
}
