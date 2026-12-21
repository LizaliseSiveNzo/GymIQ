export const DISCLAIMER_VERSION = '2026-10-v2';
export const MIN_DOB = '1901-01-01';

const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function saToday(now = new Date()) {
  const parts = Object.fromEntries(calendar.formatToParts(now).map(p => [p.type, p.value]));
  return [parts.year, parts.month, parts.day].join('-');
}

// The date picker and Postgres compare calendar dates, never UTC instants.
// A Feb 29 birthday qualifies March 1 in a non-leap year.
export function latestDob(today = saToday()) {
  const year = Number(today.slice(0, 4)) - 18;
  return year + (today.endsWith('-02-29') ? '-02-28' : today.slice(4));
}

export function dobError(value, today = saToday()) {
  if (!value) return 'Enter your date of birth to continue.';
  const d = new Date(value + 'T00:00:00Z');
  if (!/^\d{4}-\d\d-\d\d$/.test(value) || !Number.isFinite(d.valueOf()) ||
      d.toISOString().slice(0, 10) !== value || value < MIN_DOB) {
    return 'Enter a valid date of birth from 1901 onwards.';
  }
  if (value > today) return 'Your date of birth cannot be in the future.';
  if (value > latestDob(today)) return 'You must be at least 18 years old to use GymIQ.';
  return '';
}

export function onboardingComplete(profile) {
  if (!profile?.onboarded_at) return false;
  // Offline snapshots deliberately omit date of birth and acceptance details.
  if (!Object.hasOwn(profile, 'dob')) return profile.setup_complete !== false;
  return !dobError(profile.dob) && profile.disclaimer_version === DISCLAIMER_VERSION
    && Boolean(profile.disclaimer_accepted_at);
}
