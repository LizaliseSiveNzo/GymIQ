import {useEffect, useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import {storyImage} from '../../lib/insightScenes.js';
import {TOPICS, validStory} from '../../lib/insightSaved.js';
import {Icon, InsightResults} from './InsightCards.jsx';

const CACHE = 'gymiq_discover_feed_v1';
const offline = 'Could not refresh right now. Showing saved stories when available.';
const label = topic => topic[0].toUpperCase()+topic.slice(1);
function cachedFeed() {
  try {
    const value = JSON.parse(localStorage.getItem(CACHE));
    return Array.isArray(value?.stories) ? value : null;
  } catch { return null; }
}

export function storyCard(story) {
  const image = storyImage(story);
  return {kind:'story', id:story.id, title:story.title, label:label(story.topic),
    meta:story.summary, image, cover:image, story};
}

export default function DiscoverFeed(props) {
  const [feed,setFeed] = useState(cachedFeed);
  const [filter,setFilter] = useState('all');
  const [loading,setLoading] = useState(true);
  const [message,setMessage] = useState('');
  const [attempt,setAttempt] = useState(0);
  useEffect(()=>{
    let mounted = true;
    async function refresh() {
      setLoading(true);
      try {
        const {data,error} = await supabase.functions.invoke('discover-feed',{body:{}});
        if (!mounted) return;
        if (error || !Array.isArray(data?.stories)) throw Error();
        const stories = data.stories.filter(validStory);
        if (stories.length) {
          const next = {stories, updated_at:data.updated_at};
          setFeed(next);
          try { localStorage.setItem(CACHE,JSON.stringify(next)); } catch { /* Optional cache */ }
        }
        setMessage(data.unavailable ? offline :
          data.refreshing && !stories.length ? 'Finding stories. Please try again shortly.' : '');
      } catch {
        if (mounted) setMessage(offline);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    refresh();
    return ()=>{mounted=false};
  },[attempt]);

  const items = (feed?.stories||[]).filter(s=>validStory(s) && (filter==='all'||s.topic===filter)).map(storyCard);
  return <section className="gi-discover">
    <p><a href="/insights">Browse public Insights ↗</a></p>
    <div className="gi-topics" role="group" aria-label="Filter stories">
      {['all',...TOPICS].map(topic=><button type="button" key={topic} aria-pressed={filter===topic}
        onClick={()=>setFilter(topic)}>{label(topic)}</button>)}
    </div>
    {loading && !feed && <p role="status">Finding stories…</p>}
    {message && <p role="status">{message}</p>}
    {!loading && !items.length && <p>{feed?.stories?.length ? 'No stories in this topic yet.' : 'No stories available yet. Please try again later.'}</p>}
    <InsightResults {...props} items={items} featured={items[0]} heading="More stories"/>
    <div className="gi-refresh">
      {feed?.updated_at && <small>Updated {new Date(feed.updated_at).toLocaleDateString('en-ZA',{day:'numeric',month:'short'})}</small>}
      <button type="button" disabled={loading} onClick={()=>setAttempt(x=>x+1)} aria-label="Refresh Discover">
        <Icon name="refresh"/>{loading?'Refreshing…':'Refresh'}
      </button>
    </div>
    <p className="gi-quiet">AI-assisted summaries may contain mistakes. Images are conceptual. Read the original source for context.</p>
  </section>;
}

export function DiscoverStory({story,saveButton}) {
  const [message,setMessage] = useState('');
  async function share() {
    const url = 'https://www.gym-iq.co.za/insights/'+story.id;
    try {
      if (navigator.share) return await navigator.share({title:story.title,url});
      await navigator.clipboard.writeText(url);
      setMessage('GymIQ link copied.');
    } catch (e) {
      if (e?.name!=='AbortError') setMessage('Could not share. Please try again.');
    }
  }
  return <article>
    <strong>{story.source_name} · {story.published_date||'Date unavailable'}</strong>
    <p>{story.summary}</p>
    <h3>{story.evidence_type?.replaceAll('_',' ')}</h3>
    <p>{story.evidence_note}</p>
    <div className="gi-actions">
      <a href={story.source_url} target="_blank" rel="noopener noreferrer">Read source <Icon name="arrow"/></a>
      <button type="button" onClick={share}>Share</button>
      {saveButton}
    </div>
    {message && <p role="status">{message}</p>}
    <p className="gi-quiet">AI-assisted summary. Read the original source for context.</p>
  </article>;
}
