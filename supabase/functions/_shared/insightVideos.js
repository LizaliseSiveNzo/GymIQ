export const VIDEO_LANGUAGE_VERSION = 1;

export function englishVideoQuery(name, kind) {
  const suffix = kind === 'recipe' ? ' recipe how to cook site:youtube.com lang:en' : ' exercise proper form site:youtube.com lang:en';
  const safeName = String(name).replace(/[^\p{L}\p{N} -]/gu, ' ').replace(/\s+/g, ' ').trim();
  return `${Array.from(safeName).slice(0, 128 - suffix.length).join('')}${suffix}`;
}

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
    // Search results can still contain explicitly non-English titles despite lang:en.
    if (!id || !title || found.has(id) || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Arabic}]/u.test(title) || /\b(?:en espa[ñn]ol|in spanish|in japanese|in chinese)\b/i.test(title)) return [];
    found.add(id);
    return [{id, title}];
  }).slice(0, 8);
}
