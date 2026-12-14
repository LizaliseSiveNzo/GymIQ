// Render on the GymIQ origin, not the Supabase gateway (which can force HTML to text/plain).
const origin='https://www.gym-iq.co.za';
const endpoint='https://brnshmmsyfitmotauaud.supabase.co/functions/v1/discover-public';
export const topics=['strength','cardio','nutrition','longevity','supplements','medical','recovery','mobility'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=t=>t.charAt(0).toUpperCase()+t.slice(1);
const path=s=>'/insights/'+s.id;
import {storyPost} from '../src/lib/storyPost.js';
function socialImage(image){
 return image.startsWith('/discover/') ? image.replace('.webp','-share.jpg') :
   image.replace('/scenes/','/post-images/').replace('.webp','.jpg');
}
const signup='/login?mode=register&ref=insights';
function safeSource(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['nature.com','nih.gov','who.int','cdc.gov','bmj.com','jamanetwork.com','science.org','thelancet.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h))?u.href:null;}catch{return null;}
}
export function validStory(s){return !!(s&&uuid.test(s.id)&&topics.includes(s.topic)&&typeof s.title==='string'&&safeSource(s.source_url));}
const date=s=>s.published_date||'Date unavailable';
const style=`*{box-sizing:border-box}body{margin:0;background:#f7f8f4;color:#23392d;font:16px/1.6 system-ui,sans-serif}a{color:#31583c}a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #829b6f;outline-offset:3px}header{border-bottom:1px solid #dce4d9;background:white}nav,main,footer{max-width:1080px;margin:auto;padding:18px 22px}nav{display:flex;align-items:center;gap:18px;flex-wrap:wrap}nav .brand{font-size:22px;font-weight:900;letter-spacing:-.06em;text-decoration:none;margin-right:auto}nav a{font-weight:700;text-decoration:none}.btn{display:inline-block;background:#43533b;color:white;padding:12px 19px;border-radius:10px;font-weight:750;text-decoration:none;border:1px solid #43533b}.outline{background:white;color:#43533b}.hero{padding:40px 0 20px}h1,h2,h3{line-height:1.15;letter-spacing:-.035em;margin:0 0 14px}h1{font-size:clamp(32px,6vw,58px)}h2{font-size:26px}h3{font-size:21px}p{margin:0 0 16px}.eyebrow,.meta{font-size:13px;font-weight:700;color:#53674d}.eyebrow{text-transform:uppercase;letter-spacing:.12em}.lead{max-width:680px;color:#53674d;font-size:18px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:18px}.card{background:white;border:1px solid #dce4d9;border-radius:18px;overflow:hidden}.card img{width:100%;aspect-ratio:1.91;object-fit:cover;display:block}.card-body{padding:20px}.card h2{font-size:23px}.card h2 a{text-decoration:none}.card p{color:#53674d}.filters{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0 26px}.filters a{padding:7px 13px;border:1px solid #ccd7c9;border-radius:20px;text-decoration:none;background:white}.filters a[aria-current=true]{background:#43533b;color:white}.search{display:flex;gap:8px;flex-wrap:wrap}.search input{flex:1;min-width:180px;border:1px solid #b9c8b4;border-radius:10px;padding:12px;font:inherit}.search button{font:inherit;cursor:pointer}.article{max-width:760px;margin:25px auto}.article img{width:100%;border-radius:18px;display:block;margin:20px 0}.article p{font-size:18px}.note{background:white;border-left:4px solid #829b6f;padding:20px;margin:24px 0;border-radius:8px}.actions{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0}.cta{background:#e5ebe0;border:1px solid #d2ddcc;border-radius:18px;padding:26px;margin:32px 0}.small{font-size:14px!important;color:#53674d}footer{border-top:1px solid #dce4d9;font-size:14px;color:#53674d}@media(max-width:480px){nav,main,footer{padding:16px}nav{gap:10px}.hero{padding-top:22px}.btn{padding:10px 14px}.article{margin-top:12px}}`;
function layout({title,description,canonical='/insights',cover='/discover/strength-share.jpg',article=false,body,noindex=false}){
 const url=origin+canonical;
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<title>'+esc(title)+' | GymIQ Insights</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+esc(url)+'">'+
 (noindex?'<meta name="robots" content="noindex">':'')+
 '<meta property="og:type" content="'+(article?'article':'website')+'"><meta property="og:site_name" content="GymIQ"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+esc(url)+'"><meta property="og:image" content="'+esc(origin+cover)+'"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+esc(title)+'"><meta name="twitter:description" content="'+esc(description)+'"><meta name="twitter:image" content="'+esc(origin+cover)+'"><style>'+style+'</style>'+(article?'<link rel="stylesheet" href="/insight-post.css"><script type="module" src="/insight-post.js"></script>':'')+'</head><body>'+
 '<header><nav aria-label="Main navigation"><a class="brand" href="/">GYMIQ</a><a href="/insights">Insights</a><a href="/login">Sign in</a><a class="btn" href="'+esc(signup)+'">Join free</a></nav></header><main>'+body+'</main><footer>GymIQ · Fitness science, made practical. <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></footer></body></html>';
}
const cta=()=>'<aside class="cta"><div class="eyebrow">Your fitness, informed by science</div><h2>Put what you learn into practice.</h2><p>Join GymIQ to track your workouts and nutrition, explore more insights and discover coaching tools. Start with free logging; premium features are optional.</p><div class="actions"><a class="btn" href="'+esc(signup)+'">Create your free account</a><a class="btn outline" href="/login">Sign in</a><a href="/">Explore the app</a></div><p class="small">On supported devices, open GymIQ in your browser and use Install app or Add to Home Screen to install the web app.</p></aside>';
const share=s=>{const u=encodeURIComponent(origin+path(s));return '<a href="https://www.facebook.com/sharer/sharer.php?u='+u+'" target="_blank" rel="noopener noreferrer">Facebook</a><a class="btn outline" href="https://wa.me/?text='+encodeURIComponent(storyPost(s).caption)+'" target="_blank" rel="noopener noreferrer">WhatsApp</a>';};
function card(s){return '<article class="card"><a href="'+path(s)+'"><img src="'+storyPost(s).image+'" alt="" loading="lazy"></a><div class="card-body"><div class="meta">'+esc(label(s.topic))+' · '+esc(date(s))+'</div><h2><a href="'+path(s)+'">'+esc(s.title)+'</a></h2><p>'+esc(storyPost(s).teaser)+'</p><div class="meta">'+esc(s.source_name)+'</div><a href="'+path(s)+'">Read briefing →</a></div></article>';}
export function renderFeed(stories,{topic='',q=''}={}){
 const all=stories.filter(validStory),active=topics.includes(topic)?topic:'',term=q.trim().slice(0,120),lower=term.toLowerCase();
 const filtered=all.filter(s=>(!active||s.topic===active)&&(!lower||[s.title,s.summary,s.source_name].some(v=>String(v??'').toLowerCase().includes(lower))));
 const filters=['',...topics].map(t=>{const p=new URLSearchParams();if(t)p.set('topic',t);if(term)p.set('q',term);return '<a href="/insights'+(p.size?'?'+esc(p.toString()):'')+'" aria-current="'+(t===active)+'">'+(t?label(t):'All topics')+'</a>';}).join('');
 return layout({title:'Fitness research, made practical',description:'Free GymIQ briefings on fitness, nutrition, recovery and health research.',noindex:!!(active||term),body:'<section class="hero"><div class="eyebrow">GymIQ Insights · Free to read</div><h1>Fitness research, made practical.</h1><p class="lead">Explore the latest available research briefings, understand the evidence and follow the original sources. No account required.</p></section><form class="search" action="/insights" method="get"><input name="q" type="search" maxlength="120" aria-label="Search insights" placeholder="Search research" value="'+esc(term)+'">'+(active?'<input type="hidden" name="topic" value="'+active+'">':'')+'<button class="btn" type="submit">Search</button></form><div class="filters" aria-label="Topics">'+filters+'</div><section aria-label="Research briefings" class="grid">'+(filtered.length?filtered.map(card).join(''):'<p>No matching briefings yet. <a href="/insights">See all insights</a>.</p>')+'</section>'+cta()+'<p class="small">AI-assisted summaries may contain mistakes. Images are conceptual. Read the original research for full context. This is general information, not medical advice.</p>'});
}
export function renderArticle(s){
 if(!validStory(s))throw Error('Invalid story');
 const post = storyPost(s);
 return layout({title:post.headline,description:post.teaser,canonical:path(s),cover:socialImage(post.image),article:true,body:`
  <a href="/insights">← All insights</a>
  <article class="iq-reader" data-url="${esc(post.url)}">
    <div>
      <section class="iq-post">
        <img src="${esc(post.image)}" alt=""/>
        <span class="iq-tag">${esc(s.topic)}</span>
        <div class="iq-copy">
          <h1 class="iq-title">${esc(post.headline)}</h1>
          <p>${esc(post.teaser)}</p>
          <div class="iq-brand"><b>GymIQ / Insights</b>gym-iq.co.za</div>
        </div>
      </section>
      <div class="iq-tools">
        <button type="button" data-iq-action="caption">Copy caption</button>
        <button type="button" data-iq-action="download">Save image</button>
        <button type="button" data-iq-action="link">Copy link</button>
        <button type="button" data-iq-action="share">Share</button>
        ${share(s)}
      </div>
      <span role="status"></span>
      <textarea hidden readOnly aria-label="Post text"></textarea>
    </div>
    <div class="iq-info">
      <div class="iq-source">${esc(s.source_name)} · ${esc(date(s))}</div>
      <h2 class="iq-heading">${esc(s.title===post.headline?'What the research says':s.title)}</h2>
      <p>${esc(s.summary)}</p>
      <section class="note"><h2>Evidence and limitations</h2>
        <p class="meta">${esc(String(s.evidence_type??'').replaceAll('_',' '))}</p>
        <p>${esc(s.evidence_note)}</p>
      </section>
      <a class="btn" href="${esc(safeSource(s.source_url))}" target="_blank" rel="noopener noreferrer">Read original source ↗</a>
      <p class="small">AI-assisted summary. Image is conceptual. Read the original source for full context. This is general information, not medical advice.</p>
      <a href="/insights">Explore more research →</a>
    </div>
  </article>${cta()}`});
}
function errorPage(status){return layout({title:status===404?'Briefing not found':'Insights temporarily unavailable',description:'Explore GymIQ Insights.',noindex:true,body:'<section class="hero"><h1>'+(status===404?'Briefing not found':'Insights temporarily unavailable')+'</h1><p>'+(status===404?'This link may be invalid.':'Please try again shortly.')+'</p><a class="btn" href="/insights">Browse insights</a></section>'});}
export async function handler(req,res){
 const send=(status,html)=>{res.statusCode=status;res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control',status===200?'public, max-age=60, s-maxage=300':'no-store');res.end(req.method==='HEAD'?'':html);};
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return send(405,errorPage(503));}
 try{
  const url=new URL(req.url,origin),query=req.query||{};
  const routeId=url.pathname.match(/^\/(?:insights|discover\/share)\/([^/]+)\/?$/)?.[1];
  const id=query.storyId??url.searchParams.get('storyId')??routeId??null;
  if(id!==null&&(typeof id!=='string'||!uuid.test(id)))return send(404,errorPage(404));
  const upstream=await fetch(endpoint+(id?'?id='+encodeURIComponent(id):''),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000),redirect:'error'});
  if(upstream.status===404)return send(404,errorPage(404));
  if(!upstream.ok)throw Error('Upstream unavailable');
  const data=await upstream.json();
  if(id){if(!validStory(data.story)||data.story.id.toLowerCase()!==id.toLowerCase())throw Error('Invalid story response');return send(200,renderArticle(data.story));}
  if(!Array.isArray(data.stories))throw Error('Invalid feed response');
  return send(200,renderFeed(data.stories,{topic:url.searchParams.get('topic')||'',q:url.searchParams.get('q')||''}));
 }catch{return send(503,errorPage(503));}
}
