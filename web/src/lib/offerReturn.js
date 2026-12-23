import { hasAuthCallback } from './authStorage.js';
import { takeOffer } from './offerIntent.js';

// Run before the auth SDK consumes the callback. Leave the token/code intact.
if (['/', '/workout'].includes(location.pathname) && hasAuthCallback() && takeOffer()) {
  const url = new URL(location.href);
  url.searchParams.set('intent', 'upgrade');
  history.replaceState(history.state, '', url.href);
}
