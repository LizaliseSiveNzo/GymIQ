// In-app email browsers can expose the storage API but reject reads or writes.
// Test each store independently. Never promote a tab-only login to localStorage.
export function createAuthStorage() {
  const memory = new Map();
  const preference = 'gymiq_remember';
  let choice;
  const read = (store, key) => {
    try { return globalThis[store].getItem(key); } catch { return null; }
  };
  const remove = (store, key) => {
    try { globalThis[store].removeItem(key); } catch { /* unavailable */ }
  };
  function write(store, key, value) {
    try {
      globalThis[store].setItem(key, value);
      return read(store, key) === value;
    } catch { return false; }
  }
  const local = 'localStorage', tab = 'sessionStorage';
  const remember = () => choice ?? read(local, preference) !== 'false';
  return {
    setRemember(on) {
      choice = Boolean(on);
      write(local, preference, String(choice));
    },
    getItem(key) {
      if (memory.has(key)) return memory.get(key);
      return remember() ? read(local, key) ?? read(tab, key) : read(tab, key) ?? read(local, key);
    },
    setItem(key, value) {
      memory.delete(key);
      if (remember() && write(local, key, value)) {
        remove(tab, key);
        return;
      }
      remove(local, key);
      if (write(tab, key, value)) return;
      remove(tab, key);
      // Only for a failed write, never a backup of a successfully stored token.
      memory.set(key, value);
    },
    removeItem(key) {
      memory.delete(key);
      remove(local, key);
      remove(tab, key);
    },
  };
}

export function hasAuthCallback(location = globalThis.location) {
  return /(?:^#|&)access_token=/.test(location?.hash || '') ||
    new URLSearchParams(location?.search || '').has('code');
}
