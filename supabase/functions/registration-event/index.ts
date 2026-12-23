import {admin,authenticate,json} from '../_shared/launch.ts';
import {registrationEvent} from '../_shared/registrationEvent.js';

Deno.serve(async (req:Request)=>{
  if(req.method==='OPTIONS') return json({});
  if(req.method!=='POST') return json({},405);
  const dataset=Deno.env.get('META_DATASET_ID');
  const token=Deno.env.get('META_CONVERSIONS_TOKEN');
  const testCode=Deno.env.get('META_TEST_EVENT_CODE');
  const live=Deno.env.get('META_REGISTRATION_LIVE')==='true';
  if(!dataset || !/^\d+$/.test(dataset) || !token || (!live && !testCode)) return json({},503);
  const user=await authenticate(req);
  if(!user?.email_confirmed_at) return json({},401);
  try {
    const raw=await req.text();
    if(raw.length>900) return json({},400);
    const body=JSON.parse(raw);
    const agent=req.headers.get('user-agent');
    const event=registrationEvent(body,user,agent,crypto.randomUUID(),Date.now());
    if(!event) return json({},400);
    const db=admin();
    const profile=await db.from('users').select('consent_accepted_at').eq('id',user.id).single();
    if(!profile.data?.consent_accepted_at) return json({},403);
    // One claim per account. Retries reuse the same random event ID.
    const logged=await db.rpc('claim_registration_event',{p_user:user.id,p_test:!!testCode});
    if(logged.error || !logged.data) return json({},503);
    if(!logged.data.send) return json({ok:true});
    event.event_id=logged.data.event_id;
    const response=await fetch('https://graph.facebook.com/v25.0/'+dataset+'/events',{
      method:'POST',signal:AbortSignal.timeout(6000),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({data:[event],...(testCode?{test_event_code:testCode}:{})}),
    });
    if(!response.ok || (await response.json()).events_received!==1) return json({},502);
    const saved=await db.from('registration_events').update({sent_at:new Date().toISOString()})
      .eq('event_id',event.event_id);
    return saved.error ? json({},503) : json({ok:true});
  } catch {return json({},503);}
});
