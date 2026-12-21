// Same-tab recovery only. Never put health fields, consent or login credentials
// in URLs or browser storage. Already saved steps remain on the user's profile.
let pending;
let timer;
export function discardSetup() {
  clearTimeout(timer);
  pending = undefined;
}
export function rememberSetup(userId, setup) {
  if (!userId) return;
  discardSetup();
  pending = {userId, expires:Date.now()+30*60*1000, setup:{
    ...setup, form:{...setup.form, disclaimer_agreed:false},
  }};
  timer = setTimeout(discardSetup, 30*60*1000);
}
export function interruptedSetup(userId) {
  if (!pending) return null;
  if (Date.now() >= pending.expires || (userId && pending.userId !== userId)) {
    discardSetup();
    return null;
  }
  return userId ? pending.setup : true;
}
