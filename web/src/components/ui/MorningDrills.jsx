import {useResearchView} from '../../context/Research.jsx';
import {exerciseScene, sceneStyle} from '../../lib/scenes.js';
import exerciseImages from '../../lib/exerciseImages.json';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import CanopyLight from '../../shell/CanopyLight.jsx';
import './morningDrills.css';

const DRILLS = [
  { id: 'burpee', name: 'Burpee', cue: '8–12 reps', image: exerciseImages['596f9806-f757-4117-9411-d6b6462243c9'].thumbnail },
  { id: 'plank', name: 'Forearm plank', cue: 'Hold 30–60s', image: exerciseImages['63e70471-f4f0-4472-9ec6-58a978fd4e6d'].thumbnail },
  { id: 'sideplank', name: 'Side plank', cue: 'Hold 20–30s each side', image: exerciseImages['4483afda-0d6b-490c-a622-caeba3b50af2'].thumbnail },
  { id: 'plankupdown', name: 'Plank up-downs', cue: '10–15 reps', image: exerciseImages['baf2faef-22d2-4f94-a042-5314359b85af'].thumbnail },
  { id: 'birddog', name: 'Bird dog', cue: '10 each side', image: exerciseImages['1a8194d6-867e-40b8-a15d-0e993a598898'].thumbnail },
  { id: 'bicyclecrunch', name: 'Bicycle crunch', cue: '20–30 reps', image: exerciseImages['7e67b87f-e616-4f94-9d81-50810c4100a8'].thumbnail },
  { id: 'crunch', name: 'Abdominal crunch', cue: '15–25 reps', image: exerciseImages['6dd762af-c295-4fd5-bf33-b5dc8601e7ef'].thumbnail },
  { id: 'reversecrunch', name: 'Reverse crunch', cue: '10–15 reps', image: exerciseImages['8f4eb1b3-9c31-4574-8018-2e70d1a478fa'].thumbnail },
  { id: 'russiantwist', name: 'Russian twist', cue: '20–30 reps', image: exerciseImages['437866e7-5805-49a0-8f70-0490e72c72f3'].thumbnail },
  { id: 'reverselunge', name: 'Reverse lunge', cue: '10 each leg', image: exerciseImages['289e789e-b93b-486c-abe4-88cf7f681024'].thumbnail },
  { id: 'calfraise', name: 'Standing calf raise', cue: '20–30 reps', image: '/exercises/calf-raise-2f941292f6-thumb.webp' },
  { id: 'catcow', name: 'Cat-cow stretch', cue: '10 slow reps', image: exerciseImages['e42f95a9-fd2a-4441-a415-9cc4fc75851e'].thumbnail },
  { id: 'pushup', name: 'Push-up', cue: '10–20 reps', image: '/exercises/pushup-1a058306b9-thumb.webp' },
  { id: 'squat', name: 'Bodyweight squat', cue: '15–25 reps', image: exerciseImages['505e3bcb-f7f6-4f84-b83a-097507d13d85'].thumbnail },
  { id: 'wallsit', name: 'Wall sit', cue: 'Hold 30–60s', image: '/exercises/wallsit-d7e6095c40-thumb.webp' },
  { id: 'wallpushup', name: 'Wall push-up', cue: '15–20 reps', image: '/exercises/wallpushup-bb17954e33-thumb.webp' },
  { id: 'glutebridge', name: 'Glute bridge', cue: '15–20 reps', image: exerciseImages['be9037c7-0c45-409e-abd1-0ae144d0d80b'].thumbnail },
  { id: 'mountainclimber', name: 'Mountain climber', cue: '30–45s', image: '/exercises/mountainclimber-41b13c3c1e-thumb.webp' },
  { id: 'deadbug', name: 'Dead bug', cue: '10 each side', image: '/exercises/deadbug-59baebb70c-thumb.webp' },
  { id: 'superman', name: 'Superman hold', cue: 'Hold 20–30s', image: '/exercises/superman-31d5822c41-thumb.webp' },
  { id: 'hollowhold', name: 'Hollow body hold', cue: 'Hold 20–30s', image: '/exercises/hollowhold-b214244e08-thumb.webp' },
  { id: 'highknees', name: 'High knees', cue: '30–45s', image: '/exercises/highknees-92fc93c76b-thumb.webp' },
  { id: 'walkinglunge', name: 'Walking lunge', cue: '10 each leg', image: '/exercises/walkinglunge-3702636d04-thumb.webp' },
];

function localDay() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function daySeed(dateStr) {
  return Math.floor(new Date(`${dateStr}T12:00:00`).getTime() / 86400000);
}

// Deterministic daily rotation: shuffle the pool with a date seed, take 3.
function dailyThree(ids, dateStr) {
  if (!ids || ids.length < 3) return [];
  const arr = [...ids];
  let seed = daySeed(dateStr);
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr.slice(0, 3).map((id) => DRILLS.find((d) => d.id === id)).filter(Boolean);
}

export default function MorningDrills() {
  const { profile } = useAuth();
  const userId = profile?.id;
  const demo = !!profile?.demo;
  const [selected, setSelected] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!userId || demo) { setLoaded(true); return; }
    let active = true;
    supabase.from('morning_drill_prefs').select('exercise_ids').eq('user_id', userId).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (!error && data?.exercise_ids) setSelected(data.exercise_ids.filter((id) => DRILLS.some((d) => d.id === id)));
        setLoaded(true);
      });
    return () => { active = false; };
  }, [userId, demo]);

  const daily = dailyThree(selected, localDay());

  function toggle(id) { setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); }

  async function save() {
    if (selected.length < 3) return;
    if (demo) { setPicker(false); return; }
    setBusy(true); setNotice('');
    const { error } = await supabase.from('morning_drill_prefs').upsert({ user_id: userId, exercise_ids: selected, updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) setNotice(error.message);
    else { setPicker(false); setNotice('Morning drills saved.'); }
  }

  return <MorningDrillsCard selected={selected} loaded={loaded} picker={picker} busy={busy} notice={notice} demo={demo} daily={daily} onTogglePicker={()=>setPicker(p=>!p)} onToggle={toggle} onSave={save}/>;
}

export function MorningDrillsCard({selected,loaded,picker,busy,notice,demo,daily,onTogglePicker,onToggle,onSave}) {
  const [expanded,setExpanded]=useState(false);
  const configured=selected.length>=3;
  useResearchView(configured&&expanded&&!picker?'view_drills':null);
  return (
    <section className="morning-drills">
      <div className="canopy-workout drill-cover" style={sceneStyle(exerciseScene(daily?.[0]) || 'drills')}>
        <div className="training-eyebrow">Daily routine</div>
        <h2>Morning drills</h2>
        <strong>{!loaded?'Loading…':configured?'3 drills · Rotates daily':'Choose at least 3 exercises'}</strong>
        {loaded&&!demo&&<button type="button" className="btn btn-primary workout-next-button"
          aria-expanded={configured&&!picker?expanded:picker}
          onClick={configured&&!picker?()=>setExpanded(!expanded):onTogglePicker}>
          <CanopyLight/>{picker?'Close picker':!configured?'Choose exercises':expanded?'Hide drills':'Start morning drills'}
        </button>}
      </div>
      {configured&&expanded&&!picker&&<>
          <div className="morning-drills-list">
            {daily.map((d) => (
              <div className="morning-drill" key={d.id}><img src={d.image} alt={d.name} className="drill-img" loading="lazy" /><strong>{d.name}</strong><span className="drill-cue">{d.cue}</span></div>
            ))}
          </div>
          <button type="button" className="btn btn-ghost morning-drills-edit" onClick={onTogglePicker}>Edit exercises · {selected.length}</button>
        </>}

      {notice && <p className="subtle">{notice}</p>}

      {picker && (
        <div className="morning-drills-picker">
          <p className="subtle">Choose your pool — at least 3. We'll rotate 3 of them each morning.</p>
          <div className="morning-drills-options">
            {DRILLS.map((d) => (
              <label key={d.id} className={`drill-option ${selected.includes(d.id) ? 'is-on' : ''}`}>
                <input type="checkbox" checked={selected.includes(d.id)} onChange={() => onToggle(d.id)} />
                <img src={d.image} alt="" className="drill-opt-img" loading="lazy" />
                <span><b>{d.name}</b><i>{d.cue}</i></span>
              </label>
            ))}
          </div>
          <div className="launch-actions">
            <button type="button" className="btn btn-primary" disabled={busy || selected.length < 3} onClick={onSave}>
              {selected.length < 3 ? `Choose at least 3 (${selected.length})` : `Save ${selected.length} exercises`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}


