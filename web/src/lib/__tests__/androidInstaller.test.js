import {expect,it,vi} from 'vitest';
import {serveInstaller} from '../../../../supabase/functions/_shared/ownerAndroid.js';
import {verifiedInstaller} from '../androidInstaller.js';

function setup(user,access){
  const download=vi.fn(async()=>({data:new Blob(['ok'])}));
  const eq=vi.fn(()=>({maybeSingle:async()=>access}));
  const admin=()=>({from:()=>({select:()=>({eq})}),storage:{from:()=>({download})}});
  const handle=(method='POST',version)=>serveInstaller(new Request('https://example.test/',{
    method,body:method==='POST'?JSON.stringify({version,user_id:'other',path:'unexpected'}):undefined,
  }),async()=>user,admin);
  return {handle,download,eq};
}

it('never fetches a file if a session or live owner grant is missing',async()=>{
  for(const [user,access,status] of [
    [null,null,401],[{id:'a'},{data:null},403],[{id:'b'},{data:{enabled:false}},403],
    [{id:'c'},{error:true},503],
  ]){
    const {handle,download}=setup(user,access);
    expect((await handle()).status).toBe(status);
    expect(download).not.toHaveBeenCalled();
  }
});
it('only reads the authenticated owner’s private build and prevents caching',async()=>{
  const {handle,download,eq}=setup({id:'owner'},{data:{enabled:true}});
  expect((await handle('GET')).status).toBe(405);
  expect((await handle('OPTIONS')).status).toBe(204);
  expect(download).not.toHaveBeenCalled();
  const response=await handle();
  expect(response.status).toBe(200);
  expect(eq).toHaveBeenCalledWith('user_id','owner');
  expect(download).toHaveBeenCalledWith('owner/GymIQ-Health-0.1.0-test.apk');
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  expect(await response.text()).toBe('ok');
});
it('fails closed on missing storage object',async()=>{
  const {handle,download}=setup({id:'new'},{data:{enabled:true}});
  download.mockResolvedValueOnce({error:true});
  expect((await handle()).status).toBe(503);
});
it('does not save a denied, truncated or substituted installer',async()=>{
  const client=result=>({functions:{invoke:async()=>result}});
  await expect(verifiedInstaller(client({error:{context:{status:403}}}))).rejects.toThrow('owner account');
  await expect(verifiedInstaller(client({data:new Blob(['oops'])}))).rejects.toThrow('Incomplete');
  await expect(verifiedInstaller(client({data:new Blob([new Uint8Array(9900447)])}))).rejects.toThrow('verification');
});
it('serves the update only from the authenticated owner folder',async()=>{
  const {handle,download}=setup({id:'owner'},{data:{enabled:true}});
  expect((await handle('POST','../something')).status).toBe(400);
  expect(download).not.toHaveBeenCalled();
  const response=await handle('POST','0.3.0-test');
  expect(response.status).toBe(200);
  expect(download).toHaveBeenCalledWith('owner/GymIQ-Health-0.3.0-test.apk');
  expect(response.headers.get('Content-Disposition')).toContain('GymIQ-Health-0.3.0-test.apk');
});
it('requests the same version as the saved installer',async()=>{
  const invoke=vi.fn(async()=>({data:null}));
  await expect(verifiedInstaller({functions:{invoke}})).rejects.toThrow('Incomplete');
  expect(invoke).toHaveBeenCalledWith('owner-android',expect.objectContaining({body:{version:'0.3.0-test'}}));
});
it('supports the cached 0.2.0 page without changing its checksum',async()=>{
  const {handle,download}=setup({id:'owner'},{data:{enabled:true}});
  expect((await handle('POST','0.2.0-test')).status).toBe(200);
  expect(download).toHaveBeenCalledWith('owner/GymIQ-Health-0.2.0-test.apk');
});
it('denies the unified build to a different owner even with a dashboard grant',async()=>{
  const {handle,download}=setup({id:'other'},{data:{enabled:true}});
  expect((await handle('POST','1.0.1-pilot')).status).toBe(403);
  expect((await handle('POST','1.0.2-pilot')).status).toBe(403);
  expect((await handle('POST','1.0.3-pilot')).status).toBe(403);
  expect(download).not.toHaveBeenCalled();
});
it('serves the signed public installer independently of dashboard access and checks the full digest',async()=>{
  const {readFileSync}=await import('node:fs');
  const bytes=readFileSync(new URL('../../../public/downloads/GymIQ-1.2.0.apk',import.meta.url));
  const get=vi.fn(async()=>new Response(bytes));
  vi.stubGlobal('fetch',get);
  try{
    expect((await verifiedInstaller(null,undefined,true)).size).toBe(bytes.length);
    expect(get).toHaveBeenCalledWith('/downloads/GymIQ-1.2.0.apk',expect.objectContaining({credentials:'omit'}));
    bytes[100]^=1;
    await expect(verifiedInstaller(null,undefined,true)).rejects.toThrow('verification');
  }finally{vi.unstubAllGlobals();}
});
