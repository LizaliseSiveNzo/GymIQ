import {useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext.jsx';
import {exerciseScene, sceneUrl} from '../../lib/scenes.js';
import {dailyPick, dailyScene} from '../../lib/insightScenes.js';
import AppMenu from '../../components/ui/AppMenu.jsx';
import TabShell from '../../shell/TabShell.jsx';
import {InsightGuide, useInsightCatalog} from '../../components/ui/ExerciseInsight.jsx';
import {FoodInsightGuide, foodInsightMatches, mealCard} from '../../components/ui/FoodInsight.jsx';
import DiscoverFeed, {DiscoverStory, storyCard} from '../../components/ui/DiscoverFeed.jsx';
import {Icon, InsightResults, InsightRow, InsightSheet} from '../../components/ui/InsightCards.jsx';
import {insightKey, readSaved, toggleSaved, writeSaved} from '../../lib/insightSaved.js';
import images from '../../lib/exerciseImages.json';
import './insightCanopy.css';

const tabs = [['exercise','Workouts'], ['meal','Food'], ['story','Discover']];
const meals = foodInsightMatches('').map(mealCard);
const mealTerms = ['Chicken','Lasagna','Mince','Rice','Potato'];

const muscleTerms = ['Chest','Biceps','Shoulders','Back','Triceps','Quads','Glutes'];

function exerciseCards(data) {
  if (!data) return [];
  const muscles = new Map(data.muscles.map(m=>[m.id,m.name]));
  const equipment = new Map(data.equipment.map(e=>[e.id,e.name]));
  return data.exercises.map(exercise=>{
    const {id, name:title, primary_muscle_id, equipment_ids=[], secondary_muscle_fraction} = exercise;
    const meta = [muscles.get(primary_muscle_id), ...(equipment_ids||[]).map(id=>equipment.get(id))].filter(Boolean).join(' · ');
    const secondary = Object.keys(secondary_muscle_fraction||{}).map(id=>muscles.get(id));
    return {
      kind:'exercise', id, title, meta, exercise, label:'Form guide',
      image:images[id]?.thumbnail, cover:sceneUrl(exerciseScene(exercise)),
      search:[title,meta,...secondary].join(' ').toLowerCase()
    };
  });
}

function Library({food, exercises, ...actions}) {
  const [query,setQuery] = useState('');
  const [filters,setFilters] = useState(false);
  const term = query.trim().toLowerCase();
  const items = useMemo(()=>{
    if (food) return term ? foodInsightMatches(term).map(mealCard) : meals;
    return exercises.filter(item=>item.search.includes(term));
  },[term,food,exercises]);
  const featured = term ? null : dailyPick(items);

  return <>
    <div className="gi-find">
      <Icon name="search"/>
      <input type="search" value={query} onChange={e=>setQuery(e.target.value)}
        placeholder={food?'Search dishes or ingredients':'Search exercises'}
        aria-label={food?'Search food':'Search exercises'}/>
      <button type="button" aria-label="Quick filters" aria-expanded={filters} onClick={()=>setFilters(!filters)}>
        <Icon name="filter"/>
      </button>
    </div>
    {filters && <div className="gi-topics" role="group" aria-label="Quick filters">
      {['All',...(food?mealTerms:muscleTerms)].map(label=>{
        const text = label==='All' ? '' : label;
        return <button type="button" key={label} aria-pressed={term===text.toLowerCase()}
          onClick={()=>setQuery(text)}>{label}</button>;
      })}
    </div>}
    {!items.length && (food || exercises.length>0) && <p role="status">{food?
      'No meal ideas found. Try chicken, mince, rice or potato.':'No exercises found. Try a different name or muscle.'}</p>}
    <InsightResults {...actions} items={items} featured={featured}
      heading={term?'Search results':food?'More meal ideas':'Exercises'}/>
  </>;
}

function Details({item, data, saved, toggle}) {
  const saveButton = <button type="button" aria-pressed={saved} onClick={()=>toggle(item)}>
    <Icon name="bookmark"/>{saved?'Saved':'Save'}
  </button>;
  if (item.kind==='story') return <DiscoverStory story={item.story} saveButton={saveButton}/>;
  if (item.kind==='meal') return <FoodInsightGuide item={item} saveButton={saveButton}/>;
  return <>
    <strong>{item.meta}</strong>
    <InsightGuide exercise={item.exercise} data={data} actions={<div className="gi-actions">
      <Link to="/coach" state={{insightExercise:item.title}}><Icon name="chat"/>Ask Coach</Link>
      {saveButton}
    </div>}/>
  </>;
}

export default function Insight() {
  const {profile} = useAuth();
  return <InsightPage key={profile?.id} userId={profile?.id}/>;
}

function InsightPage({userId}) {
  const [tab,setTab] = useState(0);
  const [selected,setSelected] = useState(null);
  const [showSaved,setShowSaved] = useState(false);
  const [saved,setSaved] = useState(()=>readSaved(userId));
  const [temporary,setTemporary] = useState(false);
  const {data,error,retry} = useInsightCatalog();
  const exercises = useMemo(()=>exerciseCards(data),[data]);
  const catalog = useMemo(()=>new Map([...exercises,...meals].map(item=>[insightKey(item),item])),[exercises]);
  const isSaved = item=>saved.some(entry=>insightKey(entry)===insightKey(item));
  function toggle(item) {
    const next = toggleSaved(saved,item);
    setSaved(next);
    setTemporary(!writeSaved(userId,next));
  }
  const actions = {onSelect:setSelected,isSaved,toggle};
  const notice = temporary && <p role="status">Storage is unavailable. Changes to Saved will only last while this page is open.</p>;
  const savedButton = <button type="button" className="gi-saved" aria-haspopup="dialog" onClick={()=>setShowSaved(true)}>
    <Icon name="bookmark"/>Saved{saved.length>0 && <span>{saved.length}</span>}
  </button>;
  return <TabShell scene={dailyScene(tabs[tab][0])} active="insight" title="Insight" showKicker={false}
    headerTitle={<h1 className="insight-title">Insight</h1>} headerAction={<>{savedButton}<AppMenu/></>}>
    <div className="insight-page">
      <div className="gi-tabs" role="group" aria-label="Insight category" style={{'--at':tab}}>
        {tabs.map(([icon,label],index)=><button type="button" key={icon} aria-pressed={tab===index}
          onClick={()=>setTab(index)}><Icon name={icon}/>{label}</button>)}
      </div>
      {notice}
      <div hidden={tab!==0}>
        {!data && !error && <p role="status">Loading exercises…</p>}
        {error && <p role="status">{data?'Showing saved exercises. ':''}{error} <button type="button" onClick={retry}>Try again</button></p>}
        <Library exercises={exercises} {...actions}/>
      </div>
      <div hidden={tab!==1}><Library food {...actions}/></div>
      {tab===2 && <DiscoverFeed {...actions}/>}
      {showSaved && <InsightSheet onClose={()=>setShowSaved(false)}>
        {notice}
        {!saved.length && <p>Save an exercise, meal or story to find it here.</p>}
        {saved.map(entry=>{
          const key = insightKey(entry);
          const item = entry.kind==='story' ? storyCard(entry.story) : catalog.get(key);
          if (item) return <InsightRow key={key} item={item} onSelect={setSelected}/>;
          if (!data && !error && entry.kind==='exercise') return <p key={key}>Loading exercise…</p>;
          return <p key={key}>This {entry.kind} is unavailable. <button type="button" onClick={()=>toggle(entry)}>Remove</button></p>;
        })}
      </InsightSheet>}
      {selected && <InsightSheet item={selected} onClose={()=>setSelected(null)}>
        {notice}
        <Details item={selected} data={data} saved={isSaved(selected)} toggle={toggle}/>
      </InsightSheet>}
    </div>
  </TabShell>;
}

