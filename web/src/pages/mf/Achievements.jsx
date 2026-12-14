import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import TabShell from '../../shell/TabShell.jsx';
import {useAuth} from '../../context/AuthContext.jsx';
import {achievementCards,cardContent} from '../../lib/achievementCards.js';
import {renderCard} from '../../lib/renderCard.js';
import {loadExerciseProgress} from '../../lib/loadExerciseProgress.js';
import './achievementCards.css';

export function Editor({card,review=false}){
  const [portrait,setPortrait]=useState(false),[weight,setWeight]=useState(false);
  const [image,setImage]=useState(null),[message,setMessage]=useState('');
  const content=cardContent(card,weight);
  const key=JSON.stringify([content,portrait]);
  const ready=image?.key===key?image:null;
  useEffect(()=>{
    let cancelled=false,url;
    setMessage('');
    renderCard(cardContent(card,weight),portrait).then(file=>{
      if(cancelled)return;
      url=URL.createObjectURL(file);
      let share=false;
      try{share=!!navigator.share&&!!navigator.canShare?.({files:[file]});}catch{/* Offer download. */}
      setImage({key,url,file,share});
    }).catch(()=>{if(!cancelled)setImage({key,error:true});});
    return ()=>{cancelled=true;if(url)URL.revokeObjectURL(url);};
  },[key,card,weight,portrait]);
  async function share(){
    try{
      await navigator.share({files:[ready.file]});
      setMessage('Share sheet closed.');
    }catch(e){setMessage(e.name==='AbortError'?'':'Sharing is unavailable. Save the image and attach it to your post.');}
  }
  async function copy(){
    try{await navigator.clipboard.writeText(content.caption);setMessage('Caption and GymIQ link copied.');}
    catch{setMessage('Select the caption below to copy it manually.');}
  }
  return <div className="ac-editor">
    <div className="ac-frame" style={{aspectRatio:portrait?'4 / 5':'1'}}>
      {ready?.url?<img src={ready.url} alt={[content.label,content.title,content.name,content.detail,content.date].join('. ')}/>
        :<p role="status">{ready?.error?'Image unavailable. You can still copy the caption.':'Preparing your card…'}</p>}
    </div>
    <div className="ac-panel">
      <div className="ac-options" role="group" aria-label="Image shape">
        <button aria-pressed={!portrait} onClick={()=>setPortrait(false)}>Square · 1:1</button>
        <button aria-pressed={portrait} onClick={()=>setPortrait(true)}>Portrait · 4:5</button>
      </div>
      {card.visible&&<label className="ac-weight"><input type="checkbox" checked={weight} onChange={e=>setWeight(e.target.checked)}/>Show weight on card and in caption</label>}
      <div className="ac-actions">
        {ready?.share&&<button className="ac-main" onClick={share}>Share image</button>}
        {ready?.url&&<a className={ready.share?'':'ac-main'} download={ready.file.name} href={ready.url}>Save image</a>}
        <button onClick={copy}>Copy caption</button>
      </div>
      {message&&<p role="status">{message}</p>}
      <div className="ac-caption">
        <h2>Post caption</h2>
        <p>{content.caption}</p>
      </div>
      <p>Your name stays off the card. Nothing is posted automatically.</p>
      {!review&&<details><summary>What counts?</summary>
        <p>Only finished workouts with recorded working sets count here. Manual sessions without sets are left out.</p>
        <p>A weight record beats every earlier session on that exercise. Monthly gains compare best reps at the same weight this month and last. Both use weighted catalogue lifts and skip assisted or split-side sets.</p>
        <p>Milestones count workouts. Consistency shows your longest run of Monday–Sunday weeks with a workout in each.</p>
      </details>}
    </div>
  </div>;
}

export function Cards({cards,week}){
  const start=week?cards.findIndex(c=>c.type==='Week'&&c.previous===(week==='last')):0;
  const [selected,select]=useState(Math.max(0,start));
  if(!cards.length)return <section className="ac-empty">
    <h2>Your first card starts here</h2>
    <p>Finish a workout with a working set to unlock your first training milestone.</p>
    <Link to="/workout">Go to workouts →</Link>
  </section>;
  const types=[...new Set(cards.map(c=>c.type))];
  const card=cards[selected],options=cards.map((c,i)=>({...c,i})).filter(c=>c.type===card.type);
  return <>
    {start<0&&<p>No working sets found for that week. Choose a different achievement below.</p>}
    <div className="ac-types" role="group" aria-label="Achievement">
      {types.map(t=><button key={t} aria-pressed={card.type===t} onClick={()=>select(cards.findIndex(c=>c.type===t))}>{t}</button>)}
    </div>
    {options.length>1&&<select aria-label="Choose achievement" value={selected} onChange={e=>select(Number(e.target.value))}>
      {options.map(c=><option key={c.i} value={c.i}>{c.type==='Week'?(c.previous?'Last week':'This week'):c.name} · {c.date}</option>)}
    </select>}
    <Editor key={selected} card={card}/>
  </>;
}

export default function Achievements(){
  const user=useAuth().profile?.id;
  const [params]=useSearchParams(),week=params.get('week');
  const [result,setResult]=useState(null),[retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!user)return;
    let cancelled=false;
    loadExerciseProgress(()=>cancelled).then(history=>{
      if(!cancelled)setResult({user,cards:achievementCards(history)});
    }).catch(()=>{if(!cancelled)setResult({user,error:true});});
    return ()=>{cancelled=true;};
  },[user,retry]);
  return <TabShell title="Achievement cards" active="workout" showKicker={false}>
    <div className="ac">
      <div className="ac-head"><Link to={week?'/workout/report'+(week==='last'?'?week=last':''):'/workout'}>← {week?'Weekly progress':'Workouts'}</Link>
      <h1>Achievement cards</h1></div>
      {!user||result?.user!==user?<p role="status">Finding your achievements…</p>:result.error?
        <p role="alert">Couldn’t load your workouts. <button onClick={()=>{setResult(null);setRetry(n=>n+1);}}>Try again</button></p>:
        <Cards key={user+'-'+week} cards={result.cards} week={week}/>}
    </div>
  </TabShell>;
}
