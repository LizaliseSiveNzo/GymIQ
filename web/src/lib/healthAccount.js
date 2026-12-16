import {storedSession} from './supabaseClient.js';

// Health data and one-session workout choices are scoped to this signed-in account.
export function isHealthAccount(user) {
  return !!user && storedSession()?.user?.id===user;
}
