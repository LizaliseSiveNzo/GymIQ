export const installerName = 'GymIQ-Health-0.1.0-test.apk';
const checksum = '6225f257901788f5d4382106043a8eedd323557faa838bf96753efef12c50e21';

// Only hand the browser the exact Android test build verified at release.
export async function verifiedInstaller(client, signal) {
  const {data, error} = await client.functions.invoke('owner-android', {body: {}, signal});
  if (error) {
    const status = error.context?.status;
    if (status === 401 || status === 403) throw Error('Sign in with the owner account to download GymIQ Health.');
    throw Error('Couldn’t download GymIQ Health. Check your connection and try again.');
  }
  if (!(data instanceof Blob) || data.size !== 9869295) throw Error('Incomplete download. Please try again.');
  const bytes = await data.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== checksum) {
    throw Error('This file failed verification. Please try again later.');
  }
  return new Blob([bytes], {type:'application/vnd.android.package-archive'});
}
