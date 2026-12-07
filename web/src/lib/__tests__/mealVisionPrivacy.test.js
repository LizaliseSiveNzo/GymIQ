import {describe,expect,it,vi} from 'vitest';
const state=vi.hoisted(()=>({allowed:false,invoke:vi.fn()}));
vi.mock('../aiConsent.js',()=>({requireAiSharing:scope=>{if(scope!=='photo'||!state.allowed)throw Error('Photo consent required');}}));
vi.mock('../supabaseClient.js',()=>({supabase:{functions:{invoke:state.invoke}}}));
import {analyzeMealPhoto} from '../mealVision.js';

describe('photo privacy',()=>{
 it('does not read or upload a photo without photo-specific consent',async()=>{
  state.allowed=false;state.invoke.mockReset();
  await expect(analyzeMealPhoto({})).rejects.toThrow(/consent/i);
  expect(state.invoke).not.toHaveBeenCalled();
 });
});
