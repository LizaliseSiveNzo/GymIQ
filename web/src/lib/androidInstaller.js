export const installerName = 'GymIQ-Health-0.3.0-test.apk';
export const unifiedName = 'GymIQ-1.2.0.apk';
const unifiedHash = '139cc74bb66919bcc00a3701988489114fd588582b1279dbd0933c1decf92de4';
const companionHash = 'a81e248dbb879ad5b5166b2f7dd8fc50d14e9744d103abefa430db1563112505';

// Only hand the browser the exact Android build verified at release.
export async function verifiedInstaller(client, signal, unified = false) {
  const size = unified ? 3490526 : 9900447;
  const checksum = unified ? unifiedHash : companionHash;
  const {data,error} = unified
    ? await fetch('/downloads/'+unifiedName,{signal,credentials:'omit',redirect:'error'}).then(async response=>{
        if(!response.ok)throw Error('Couldn’t download GymIQ. Try again in Chrome.');
        return {data:await response.blob()};
      })
    : await client.functions.invoke('owner-android', {body: {version:'0.3.0-test'}, signal});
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
