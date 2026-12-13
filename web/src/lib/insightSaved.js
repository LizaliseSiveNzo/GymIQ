export const TOPICS = ['strength','cardio','nutrition','longevity','supplements','medical','recovery','mobility'];

export function validStory(story) {
  if (!TOPICS.includes(story?.topic) || typeof story.title !== 'string' ||
      typeof story.id !== 'string' || !/^[\w-]+$/.test(story.id)) return false;
  try {
    const url = new URL(story.source_url);
    return url.protocol === 'https:' && !url.username && !url.password &&
      ['source_name','summary','evidence_note','evidence_type','published_date'].every(
        field => story[field] == null || typeof story[field] === 'string'
      );
  } catch { return false; }
}

export const insightKey = item => item.kind + ':' + item.id;

// Look up guides and meals from the current catalog. Retain the public story
// itself because it can rotate out of Discover before the reader comes back.
export function toggleSaved(list, item) {
  const others = list.filter(entry => insightKey(entry) !== insightKey(item));
  if (others.length !== list.length) return others;
  const entry = {kind:item.kind, id:item.id};
  if (item.kind === 'story') entry.story = item.story;
  return [entry, ...list];
}

function storage() {
  return localStorage.getItem('gymiq_remember') === 'false' ? sessionStorage : localStorage;
}
const key = userId => 'gymiq_insight_saved_v1:' + userId;
export function readSaved(userId) {
  if (!userId) return [];
  try {
    const records = JSON.parse(storage().getItem(key(userId)));
    if (!Array.isArray(records)) return [];
    return records.filter(item => typeof item?.id === 'string' &&
      (['exercise','meal'].includes(item.kind) ||
       (item.kind === 'story' && validStory(item.story) && item.id === item.story.id)));
  } catch { return []; }
}

export function writeSaved(userId, list) {
  if (!userId) return false;
  try {
    storage().setItem(key(userId), JSON.stringify(list));
    return true;
  } catch { return false; }
}
