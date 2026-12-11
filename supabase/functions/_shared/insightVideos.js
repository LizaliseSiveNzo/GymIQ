export function youtubeVideoId(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    let id = null;
    if (host === 'youtu.be') id = url.pathname.slice(1);
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)) {
      if (url.pathname === '/watch') id = url.searchParams.get('v');
      else if (/^\/(shorts|embed)\//.test(url.pathname)) id = url.pathname.split('/')[2];
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
  } catch { return null; }
}

export function extractInsightVideos(results) {
  const found = new Set();
  return (Array.isArray(results) ? results : []).flatMap(item => {
    const id = youtubeVideoId(item?.url);
    const title = typeof item?.title === 'string' ? item.title.trim().slice(0, 160) : '';
    if (!id || !title || found.has(id)) return [];
    found.add(id);
    return [{id, title}];
  }).slice(0, 8);
}
