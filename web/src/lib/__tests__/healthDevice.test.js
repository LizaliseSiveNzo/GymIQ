import {it,expect,vi,beforeEach,afterEach} from 'vitest';
import {ownerPilot} from '../ownerPilot.js';
import {storedSession} from '../supabaseClient.js';
import {deviceAction} from '../healthDevice.js';
import {saveDeviceWeek,healthTabOn,clearPhone,toggleHealthTab} from '../phoneHealth.js';

vi.mock('../ownerPilot.js',()=>({ownerPilot:vi.fn(),useOwnerPilot:vi.fn()}));
vi.mock('../supabaseClient.js',()=>({storedSession:vi.fn()}));
vi.mock('../phoneHealth.js',()=>({
  healthTabOn:vi.fn(),clearPhone:vi.fn(),saveDeviceWeek:vi.fn(),toggleHealthTab:vi.fn(),readPhone:async()=>({data:null})
}));
const port={postMessage:vi.fn(),onmessage:null};
const user='test';
function respond(code,payload){
  port.postMessage.mockImplementationOnce(raw=>{
    const {id}=JSON.parse(raw);
    port.onmessage({data:JSON.stringify({id:'stale',code:'empty'})});
    port.onmessage({data:JSON.stringify({id,code,payload})});
  });
}
beforeEach(()=>{
  vi.resetAllMocks();
  vi.stubGlobal('window',{GymIQDevice:port});
  storedSession.mockReturnValue({user:{id:user}});
  ownerPilot.mockResolvedValue(true);
  healthTabOn.mockReturnValue(false);
});
afterEach(()=>vi.unstubAllGlobals());
it('does not request installation or readings on a denied account or inactive tab',async()=>{
  await deviceAction(user,'refresh');
  ownerPilot.mockResolvedValue(false);
  await deviceAction(user,'connect',[0]);
  expect(port.postMessage).not.toHaveBeenCalled();
});
it('does not activate after cancellation or permission denial',async()=>{
  for(const code of ['cancel','denied','installFailed']){
    respond(code);
    expect(await deviceAction(user,'connect',[0])).toBe(code);
  }
  expect(toggleHealthTab).not.toHaveBeenCalled();
});
it('rejects unexpected readings and ignores replies after an account switch',async()=>{
  respond('ok',[1,Date.now(),'2026-12-16',null,[420],null]);
  expect(await deviceAction(user,'connect',[0])).toBe('retry');
  port.postMessage.mockImplementationOnce(raw=>{
    storedSession.mockReturnValue(null);
    port.onmessage({data:JSON.stringify({id:JSON.parse(raw).id,code:'empty'})});
  });
  await deviceAction(user,'connect',[0]);
  expect(saveDeviceWeek).not.toHaveBeenCalled();
  expect(toggleHealthTab).not.toHaveBeenCalled();
});
it('shows Health after consent with no readings and clears the local copy on disconnect',async()=>{
  respond('empty');
  expect(await deviceAction(user,'connect',[0])).toBe('empty');
  expect(toggleHealthTab).toHaveBeenCalledWith(user,true);
  respond('removed');
  expect(await deviceAction(user,'disconnect')).toBe('removed');
  expect(clearPhone).toHaveBeenCalledWith(user);
});
