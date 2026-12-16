export const installerName = 'GymIQ-Health-0.3.0-test.apk';
export const unifiedName = 'GymIQ-1.0.1-pilot.apk';
const unifiedHash = '00b6a4c395c81a311b5ae71636f032c630fe88ec289a5506388ba955d1740ea4';
const companionHash = 'a81e248dbb879ad5b5166b2f7dd8fc50d14e9744d103abefa430db1563112505';

// Only hand the browser the exact Android test build verified at release.
export async function verifiedInstaller(client, signal, unified = false) {
  const size = unified ? 3454281 : 9900447;
  const checksum = unified ? unifiedHash : companionHash;
  const version = unified ? '1.0.1-pilot' : '0.3.0-test';
  const {data, error} = await client.functions.invoke('owner-android', {body: {version}, signal});
  if (error) {
    const status = error.context?.status;
    if (status === 401 || status === 403) throw Error('Sign in with the owner account to download this app.');
    throw Error('Couldn’t download this app. Check your connection and try again.');
  }
  if (!(data instanceof Blob) || data.size !== size) throw Error('Incomplete download. Please try again.');
  const bytes = await data.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== checksum) {
    throw Error('This file failed verification. Please try again later.');
  }
  return new Blob([bytes], {type:'application/vnd.android.package-archive'});
}
