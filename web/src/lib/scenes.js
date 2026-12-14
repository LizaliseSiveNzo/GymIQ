// Only curated asset keys reach CSS. Titles, exercise names and dates are never URLs.
const muscles = {
  chest:'chest', front_delts:'shoulders', side_delts:'shoulders', rear_delts:'shoulders',
  biceps:'arms', forearms:'arms', triceps:'triceps',
  upper_back:'back', lats:'back', traps:'back', neck:'back', lower_back:'hinge',
  abs:'core', obliques:'obliques', quads:'squat', glutes:'hinge', hamstrings:'hinge',
  abductors:'lunge', adductors:'lunge', calves:'lunge',
};

const normal = name => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

// Freestyle and resumed logs can contain only a name. Specific moves come before
// broad matches (leg curl vs curl, shoulder press vs bench press, etc.).
const moves = [
  [/\b(stretch|mobility|yoga|warm up|cool down)\b/, 'mobility'],
  [/\b(high knees|morning drills)\b/, 'drills'],
  [/\b(hiit|burpees?|conditioning|battle ropes?|jumping jacks?|mountain climbers?)\b/, 'hiit'],
  [/\b(cardio|endurance|sprints?|run|running|jogging|cycling|treadmill|skipping)\b/, 'cardio'],
  [/\b(side plank|pallof|wood ?chop\w*|russian twist|obliques?)\b/, 'obliques'],
  [/\b(abs?|core|abdominal|plank|crunch(es)?|sit ups?|leg raises?|dead bug|bird dog|hollow|dragon flag|[lv] sit|pike compression)\b/, 'core'],
  [/\b(lunges?|split squat|step ups?|calf|calves|tibialis|hip (abduction|adduction))\b/, 'lunge'],
  [/\b(squats?|wall sit|leg (press|extension)|quads?)\b/, 'squat'],
  [/\b(deadlifts?|rdl|glutes?|hamstrings?|leg curl|hip thrust|hip hinge|pull through|good morning|back extension|superman|hyperextension)\b/, 'hinge'],
  [/\b(triceps?|dips?|push ?down|skull ?crusher|close grip .*bench press)\b/, 'triceps'],
  [/\b(shoulders?|delts?|lateral raise|front raise|upright row|reverse pec deck|reverse cable fly|face pull|military press|arnold press|overhead press|pike push up)\b/, 'shoulders'],
  [/\b(pull ups?|chin ups?|pull ?down|pullover|rows?|shrugs?|lats?|traps?|front lever|muscle up|skin the cat|back)\b/, 'back'],
  [/\b(chest|bench press|pec deck|push ups?|flys?|flyes|planche)\b/, 'chest'],
  [/\b(biceps?|forearms?|arms|curls?)\b/, 'arms'],
  [/\b(farmer|carry|carries|full body|total body)\b/, 'full'],
];

function matchMove(name) {
  return moves.find(([pattern])=>pattern.test(name))?.[1];
}

export function exerciseScene(item, primaryMuscle) {
  const name = normal(item?.name);
  // A lunge and a squat often have the same primary muscle.
  if (/\b(lunges?|split squat|step ups?)\b/.test(name)) return 'lunge';
  if (/\b(side plank|russian twist|wood ?chop\w*)\b/.test(name)) return 'obliques';
  if (/\b(stretch|mobility|high knees|burpees?|battle ropes?)\b/.test(name)) return matchMove(name);
  const id = primaryMuscle || item?.primary_muscle_id || item?.exercises?.primary_muscle_id;
  return (Object.hasOwn(muscles,id) && muscles[id]) || matchMove(name);
}

export function workoutScene(day, rows = []) {
  const title = normal(day?.name || day?.label);
  if (/\b(rest|recovery)\b/.test(title)) return 'rest';
  if (/\b(full body|total body)\b/.test(title)) return 'full';
  if (/^(?:[a-z] )?push(?: |$)/.test(title)) return 'chest';
  if (/^(?:[a-z] )?pull(?: |$)/.test(title)) return 'back';
  if (/^upper( body)?( [ab])?$/.test(title)) return 'shoulders';
  const lower = /\b(lower( body)?|legs?)\b/.test(title) && !/lower back/.test(title);
  // Multi-muscle titles often include accessories after the main focus.
  const first = title.replace(/^[a-z] /,'').split(' ')[0];
  if (['chest','arms','shoulders','back','core','abs'].includes(first)) return matchMove(first);
  const named = matchMove(title);
  if (title.includes('lower back')) return 'hinge';
  if (named && !lower) return named;

  const scores = new Map();
  for (const row of rows) {
    const key = exerciseScene(row);
    if (!key || row.optional || (lower && !['squat','lunge','hinge'].includes(key))) continue;
    scores.set(key, (scores.get(key) || 0) + Math.max(1, Number(row.target_sets) || 1));
  }
  // Ties retain programme order, so refreshing never shuffles the cover.
  const primary = [...scores].sort((a,b)=>b[1]-a[1])[0]?.[0];
  return primary || named || (lower ? 'squat' : 'full');
}

export function trainingScene({days, exercises, sessions, plan, today}) {
  const completed = sessions.find(s=>s.day===today && s.day_id)?.day_id;
  if (!completed && plan.resting) return 'rest';
  const id = completed || plan.next;
  const day = days.find(d=>d.id===id);
  if (!day) return days.length ? 'rest' : 'full';
  return workoutScene(day, (exercises || []).filter(e=>e.day_id===id));
}

export function foodScene(section, day) {
  // Interpret the already-local diary date as a calendar day, independent of DST.
  const ordinal = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) || 0;
  const index = ((ordinal % 3) + 3) % 3;
  if (section==='builder' || section==='barcode') return 'prep';
  if (section==='insights' || section==='sources') return 'bowl';
  if (section==='goals' || section==='weight') return 'breakfast';
  if (section==='plan') return ['prep','bowl','breakfast'][index];
  return ['bowl','breakfast','prep'][index];
}

const focus = {
  'form-study':28, 'garden-kitchen':20, 'bio-lab':23, 'coach-terrace':21,
  'coach-garden':22, 'mobility-grove':33, 'mobility-falls':33, 'voice-grove':50, 'voice-falls':50,
  core:50, obliques:40, chest:20, back:8, squat:12, arms:6, shoulders:25,
  full:3, hinge:9, lunge:9, triceps:4, cardio:15, hiit:15, mobility:17,
  drills:4, rest:10, bowl:52, breakfast:54, prep:53,
};

export function sceneUrl(key) {
  return '/scenes/' + (Object.hasOwn(focus,key) ? key : 'full') + '.webp';
}

export function sceneStyle(key) {
  return key && Object.hasOwn(focus,key)
    ? {'--gym-scene':'url("' + sceneUrl(key) + '")', '--gym-focus':focus[key] + '%'}
    : undefined;
}
