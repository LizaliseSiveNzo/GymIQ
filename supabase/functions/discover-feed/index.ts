import {hasPremium} from '../_shared/premium.ts';
import {admin,authenticate,json} from '../_shared/launch.ts';
import {callDeepSeek,deepseekPayload} from '../_shared/deepseek.js';
import {buildDiscover} from '../_shared/discoverPipeline.js';
import {mergeFeedIds} from '../_shared/discover.js';

async function post(key:string,path:string,body:unknown){const response=await fetch('https://api.deepseek.com/v1/tools/'+path,{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('provider unavailable');return await response.json()}
async function model(key:string,system:string,user:string){const result=await callDeepSeek(key,deepseekPayload([{role:'system',content:system},{role:'user',content:user}],{maxTokens:3500}));return JSON.parse(result.message?.content||'{}')}
async function readFeed(db:any){const {data:state,error}=await db.from('discover_feed_state').select('story_ids,updated_at,lease_until').eq('id',true).single();if(error)throw error;let stories=[];if(state.story_ids?.length){const rows=await db.from('discover_stories').select('id,source_url,source_name,title,summary,evidence_note,evidence_type,topic,published_date').in('id',state.story_ids);if(rows.error)throw rows.error;const lookup=new Map((rows.data||[]).map((s:any)=>[s.id,s]));stories=state.story_ids.map((id:string)=>lookup.get(id)).filter(Boolean)}return {stories,updated_at:state.updated_at,refreshing:!!state.lease_until&&Date.parse(state.lease_until)>Date.now()}}

Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return json({});if(req.method!=='POST')return json({error:'Method not allowed'},405);
 if(!await authenticate(req))return json({error:'Sign in to continue.'},401);
 const db=admin();
 try{
  const existing=await readFeed(db);const stale=!existing.updated_at||Date.now()-Date.parse(existing.updated_at)>86400000;
  if(!stale || !await hasPremium(req))return json(existing);
  const key=Deno.env.get('DEEPSEEK_API_KEY')?.trim();if(!key)return json({...existing,unavailable:true});
  const token=crypto.randomUUID();const claim=await db.rpc('claim_discover_refresh',{p_token:token});
  if(claim.error)return json({...existing,unavailable:true});if(!claim.data)return json({...existing,unavailable:!existing.refreshing});
  try{
   const checked=await buildDiscover({model:(system:string,user:string)=>model(key,system,user),post:(path:string,body:unknown)=>post(key,path,body),today:new Date().toISOString().slice(0,10),existing:existing.stories});
   const saved=await db.from('discover_stories').upsert(checked,{onConflict:'source_url'}).select('id,source_url');if(saved.error)throw saved.error;
   const idByUrl=new Map((saved.data||[]).map((s:any)=>[s.source_url,s.id]));const newIds=checked.map((s:{source_url:string})=>idByUrl.get(s.source_url)).filter(Boolean);if(!newIds.length)throw Error('no stories saved');
   const ids=mergeFeedIds(newIds,existing.stories.map((s:any)=>s.id));
   const completed=await db.rpc('finish_discover_refresh',{p_token:token,p_ids:ids});if(completed.error||!completed.data)throw Error('refresh expired');
   return json(await readFeed(db));
  }catch{console.error('discover-feed: refresh failed');return json({...existing,unavailable:true});}
 }catch{return json({error:'Discover is temporarily unavailable.'},503)}
});
