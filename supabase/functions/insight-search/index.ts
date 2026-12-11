import {admin, authenticate, json} from '../_shared/launch.ts';
import {extractInsightVideos} from '../_shared/insightVideos.js';
import {cacheFresh} from '../_shared/insightCache.js';
import {withInsightLease} from '../_shared/insightLease.js';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return json({});
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
  const user = await authenticate(req);
  if (!user) return json({error: 'Please sign in to find videos.'}, 401);
  try {
    const raw = await req.text();
    if (raw.length > 300) return json({error: 'Invalid request.'}, 400);
    const body = JSON.parse(raw);
    if (typeof body.exercise_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.exercise_id)) return json({error: 'Invalid exercise.'}, 400);
    const db = admin();
    const exercise = await db.from('exercises').select('id,name').eq('id', body.exercise_id).eq('is_custom', false).maybeSingle();
    if (exercise.error || !exercise.data) return json({error: 'Exercise not found.'}, 404);
    const cached = await db.from('insight_video_cache').select('videos,status,updated_at').eq('exercise_id', exercise.data.id).maybeSingle();
    if (cached.error) return json({error: 'Video search is temporarily unavailable.'}, 503);
    if (cacheFresh(cached.data)) return cached.data.status==='unavailable'?json({error:'Video search is temporarily unavailable.'},503):json({videos: cached.data.videos});
    return await withInsightLease(db,`exercise:${exercise.data.id}`,async()=>{
      const current=await db.from('insight_video_cache').select('videos,status,updated_at').eq('exercise_id',exercise.data.id).maybeSingle();
      if(current.error)throw Error('cache unavailable');
      if(!cacheFresh(current.data))return null;
      return current.data.status==='unavailable'?json({error:'Video search is temporarily unavailable.'},503):json({videos:current.data.videos});
    },async()=>{
    const key = Deno.env.get('DEEPSEEK_API_KEY')?.trim();
    if (!key) return json({error: 'Video search is temporarily unavailable.'}, 503);
    const reserved = await db.rpc('reserve_insight_search', {p_user: user.id});
    if (reserved.error) return json({error: 'Video search is temporarily unavailable.'}, 503);
    if (!reserved.data) return json({error: 'Video search limit reached. Please try again later.'}, 429);
    const name = String(exercise.data.name).replace(/[^\p{L}\p{N} -]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    let response:Response;try{response = await fetch('https://api.deepseek.com/v1/tools/search', {
      method: 'POST', headers: {'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({query: `${name} exercise proper form site:youtube.com`, count: 15, need_content: false}),
      signal: AbortSignal.timeout(12000),
    });}catch{await db.from('insight_video_cache').upsert({exercise_id:exercise.data.id,videos:[],status:'unavailable',updated_at:new Date().toISOString()});return json({error:'Video search is temporarily unavailable.'},503);}
    if (!response.ok){await db.from('insight_video_cache').upsert({exercise_id:exercise.data.id,videos:[],status:'unavailable',updated_at:new Date().toISOString()});return json({error: 'Video search is temporarily unavailable.'}, 503);}
    let result;try{result=await response.json();if(!Array.isArray(result?.results))throw Error('Invalid search response');}catch{await db.from('insight_video_cache').upsert({exercise_id:exercise.data.id,videos:[],status:'unavailable',updated_at:new Date().toISOString()});return json({error:'Video search is temporarily unavailable.'},503);}
    const videos = extractInsightVideos(result.results);
    await db.from('insight_video_cache').upsert({exercise_id: exercise.data.id, videos, status:'complete', updated_at: new Date().toISOString()});
    return json({videos});
    });
  } catch { return json({error: 'Video search is temporarily unavailable.'}, 503); }
});
