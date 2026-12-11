import {admin,authenticate,json} from '../_shared/launch.ts';
import {foodInsightRecipe} from '../_shared/nutrition/foodInsightRecipes.js';
import {extractInsightVideos} from '../_shared/insightVideos.js';
import {extractRecipeSources} from '../_shared/foodInsightSources.js';

Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return json({});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const user=await authenticate(req);
 if(!user)return json({error:'Please sign in to find recipes.'},401);
 try{
  const raw=await req.text();if(raw.length>200)return json({error:'Invalid request.'},400);
  const body=JSON.parse(raw);const recipe=typeof body.recipe_id==='string'?foodInsightRecipe(body.recipe_id):null;
  if(!recipe)return json({error:'Meal not found.'},404);
  const db=admin();
  const cached=await db.from('food_insight_search_cache').select('videos,sources,updated_at').eq('recipe_id',recipe.id).maybeSingle();
  if(cached.error)return json({error:'Recipe search is temporarily unavailable.'},503);
  if(cached.data&&Date.now()-Date.parse(cached.data.updated_at)<7*86400000)return json({videos:cached.data.videos,sources:cached.data.sources});
  const key=Deno.env.get('DEEPSEEK_API_KEY')?.trim();if(!key)return json({error:'Recipe search is temporarily unavailable.'},503);
  async function search(query:string){
   const reserved=await db.rpc('reserve_insight_search',{p_user:user.id});
   if(reserved.error||!reserved.data)throw Error('Search limit or service unavailable');
   const response=await fetch('https://api.deepseek.com/v1/tools/search',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({query,count:15,need_content:false}),signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error('Search unavailable');
   return (await response.json()).results;
  }
  const name=recipe.name.replace(/[^\p{L}\p{N} -]/gu,' ').replace(/\s+/g,' ').trim().slice(0,35);
  const [videoResult,sourceResult]=await Promise.allSettled([
   search(`${name} recipe how to cook site:youtube.com`),
   search(`${name} recipe site:bbcgoodfood.com OR site:eatingwell.com OR site:allrecipes.com`),
  ]);
  if(videoResult.status==='rejected'&&sourceResult.status==='rejected')return json({error:'Recipe search is temporarily unavailable.'},503);
  const videos=videoResult.status==='fulfilled'?extractInsightVideos(videoResult.value):[];
  const sources=sourceResult.status==='fulfilled'?extractRecipeSources(sourceResult.value):[];
  if(videoResult.status==='fulfilled'&&sourceResult.status==='fulfilled'&&(videos.length||sources.length))await db.from('food_insight_search_cache').upsert({recipe_id:recipe.id,videos,sources,updated_at:new Date().toISOString()});
  return json({videos,sources,partial:videoResult.status==='rejected'||sourceResult.status==='rejected'});
 }catch{return json({error:'Recipe search is temporarily unavailable.'},503)}
});
