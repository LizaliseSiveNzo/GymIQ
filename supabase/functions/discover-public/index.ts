import {admin} from '../_shared/launch.ts';
import {sourceUrl,TOPICS} from '../_shared/discover.js';

// Public, read-only projection of the same reviewed stories used by Discover.
// No user data, refresh leases, AI calls, or database writes are exposed.
const fields='id,title,summary,source_url,source_name,topic,evidence_note,evidence_type,published_date';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const valid=(s:any)=>s&&uuid.test(s.id)&&TOPICS.includes(s.topic)&&!!sourceUrl(s.source_url);
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':status===200?'public, max-age=60':'no-store',
 'X-Content-Type-Options':'nosniff'
}});
Deno.serve(async(req:Request)=>{
 if(req.method!=='GET')return reply({error:'Method not allowed'},405);
 const id=new URL(req.url).searchParams.get('id');
 if(id!==null&&!uuid.test(id))return reply({error:'Story not found'},404);
 try{
  const db=admin();
  if(id!==null){
   const {data,error}=await db.from('discover_stories').select(fields).eq('id',id).maybeSingle();
   if(error)throw error;
   return valid(data)?reply({story:data}):reply({error:'Story not found'},404);
  }
  const {data,error}=await db.from('discover_stories').select(fields)
   .order('published_date',{ascending:false,nullsFirst:false}).order('created_at',{ascending:false}).limit(60);
  if(error)throw error;
  return reply({stories:(data||[]).filter(valid)});
 }catch{return reply({error:'Insights temporarily unavailable'},503);}
});
