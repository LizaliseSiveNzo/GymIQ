export const UPDATE_LOCK='gymiq-active-work-and-update-v1';

// Web Locks are origin-wide, including other tabs and installed app windows.
export async function withSaveGuard(operation,locks=globalThis.navigator?.locks){
 if(!locks?.request)return operation();
 return locks.request(UPDATE_LOCK,{mode:'shared'},operation);
}
export async function withUpdateGuard(operation,locks=globalThis.navigator?.locks){
 if(!locks?.request)return {status:'unsupported'};
 return locks.request(UPDATE_LOCK,{mode:'exclusive',ifAvailable:true},async lock=>{
  if(!lock)return {status:'busy'};
  return {status:'complete',value:await operation()};
 });
}
