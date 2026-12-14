import {sceneUrl, workoutScene} from './scenes.js';

export function localOrdinal(now = new Date()) {
  return Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()) / 86400000);
}

export function dailyPick(items, day = localOrdinal()) {
  if (!items.length) return undefined;
  return items[((day % items.length) + items.length) % items.length];
}

const headers = {
  exercise:['form-study','full','back','squat'],
  meal:['garden-kitchen','bowl','breakfast','prep'],
  story:['bio-lab','mobility-falls','cardio','rest'],
  chat:['coach-terrace','coach-garden','form-study'],
  live:['voice-grove','voice-falls'],
};

export function dailyScene(section, day) {
  return dailyPick(headers[section],day);
}

const topics = {
  strength:['form-study','chest','shoulders','squat','back'],
  cardio:['cardio','hiit','drills'],
  nutrition:['garden-kitchen','bowl','prep','breakfast'],
  longevity:['mobility','drills','rest'],
  supplements:[null,'bio-lab'],
  medical:['bio-lab',null],
  recovery:['rest','mobility-falls','mobility'],
  mobility:['mobility-grove','mobility-falls','mobility'],
};

// Stable even after filtering, refreshing or opening a saved story.
export function storyImage({topic,id}) {
  if (!Object.hasOwn(topics,topic)) return sceneUrl('bio-lab');
  let seed=0;
  for(const c of String(id)) seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
  const key=dailyPick(topics[topic],seed);
  return key ? sceneUrl(key) : '/discover/'+topic+'.webp';
}

export function proposalScene({kind,payload}) {
  if (kind==='workout') {
    const day=payload.generated?.days?.[0];
    return workoutScene(day,day?.exercises);
  }
  if (kind==='meal_plan') return 'prep';
  if (payload.slot==='breakfast') return 'breakfast';
  return kind==='log_food' ? 'bowl' : 'garden-kitchen';
}
