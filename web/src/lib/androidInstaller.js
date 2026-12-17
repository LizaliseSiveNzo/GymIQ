export const installerName = 'GymIQ-Health-0.3.0-test.apk';
export const unifiedName = 'GymIQ-1.4.0.apk';
export const unifiedPath = '/downloads/'+unifiedName;
export const unifiedHash = '70db98b6face3f2877042b36cdbc66af5d60dd773276debe80fa046e7117fde7';
const companionHash = 'a81e248dbb879ad5b5166b2f7dd8fc50d14e9744d103abefa430db1563112505';

// Verify a file in memory for the alternate download or the private companion.
export async function verifiedInstaller(client, signal, unified = false) {
  const size = unified ? 3498718 : 9900447;
  const checksum = unified ? unifiedHash : companionHash;
  const {data,error} = unified
    ? await fetch(unifiedPath,{signal,credentials:'omit',redirect:'error'}).then(async response=>{
        if(!response.ok)throw Error('Couldn’t download GymIQ. Try another browser.');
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
