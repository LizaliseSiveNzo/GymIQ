// User consent to send data to third-party AI providers (DeepSeek coach, Gemini
// photo analysis / read-aloud). On by default; users can opt out.
const KEY = 'gymiq_ai_consent';
let memoryChoice = null, storageBlocked = false;
export function getAiConsent() {
  if(storageBlocked)return memoryChoice ?? true;
  try { return localStorage.getItem(KEY) !== '0'; } catch { return memoryChoice ?? true; }
}
export function setAiConsent(allow) {
  memoryChoice=!!allow;
  try { localStorage.setItem(KEY, allow ? '1' : '0');storageBlocked=false; } catch { storageBlocked=true; }
}
export function requireAiSharing() {
  if(!getAiConsent())throw Error('AI sharing is turned off. Enable it in Coach settings.');
}
