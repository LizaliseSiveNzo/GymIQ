// Only retry operations that the server rejected before they could commit.
// A network timeout, validation failure or an authenticated 403 is not a retry.
export class SetupSignInRequired extends Error {
  constructor() { super('Sign in again to continue setup. Your choices are still here in this tab.'); }
}

function sameUser(session, id) {
  return Boolean(id && session?.user?.id === id && session.access_token);
}
function rejected(error) {
  return error?.status === 401 || ['PGRST301','PGRST303'].includes(error?.code);
}

export function setupSession(auth, userId, currentSession) {
  let refreshing;
  function assertActive() {
    const current = currentSession();
    if (!sameUser(current, userId)) throw new SetupSignInRequired();
    return current;
  }
  async function read() {
    assertActive();
    const { data, error } = await auth.getSession();
    assertActive();
    if (error) {
      if (error.status >= 500 || error.name === 'AuthRetryableFetchError') throw error;
      throw new SetupSignInRequired();
    }
    const session = data?.session;
    if (session && !sameUser(session, userId)) throw new SetupSignInRequired();
    return session;
  }
  async function renew() {
    // Only the live SDK session may supply a missing refresh token. A cached
    // profile, persisted draft or previous user's session cannot authorise a write.
    const current = assertActive();
    if (!current.refresh_token) throw new SetupSignInRequired();
    const { data, error } = await auth.refreshSession({ refresh_token: current.refresh_token });
    if (error && (error.status >= 500 || error.name === 'AuthRetryableFetchError')) throw error;
    if (error || !sameUser(data?.session, userId) || !(await read())) throw new SetupSignInRequired();
  }
  function refresh() {
    if (!refreshing) refreshing = renew().finally(() => { refreshing = null; });
    return refreshing;
  }
  async function ensure() {
    if (!await read()) await refresh();
  }
  async function run(operation) {
    const before = await read();
    if (!before) await refresh();
    for (let attempt=0; attempt<2; attempt++) {
      assertActive();
      try {
        const result = await operation();
        if (result?.error) throw Object.assign(result.error, {status:result.status ?? result.error.status});
        assertActive();
        return result;
      } catch (error) {
        if (!rejected(error)) throw error;
        // Never rotate twice, even when the first refresh was during preflight.
        if (attempt || !before) throw new SetupSignInRequired();
        const latest = await read();
        if (!latest || latest.access_token === before.access_token) await refresh();
      }
    }
  }
  return {ensure, run};
}

export function setupMessage(error) {
  if (error instanceof SetupSignInRequired) return error.message;
  if (error?.code === '42501' || error?.status === 403) {
    return 'We couldn’t save this change to your account. Please try again or contact GymIQ support.';
  }
  if (error?.code === '23514' && /^(Enter a valid date|Your date of birth|You must be at least 18|Read and accept)/.test(error.message)) return error.message;
  if (error?.message === 'Could not confirm your setup. Please try again.') return error.message;
  return 'We couldn’t save this step. Check your connection and try again.';
}
