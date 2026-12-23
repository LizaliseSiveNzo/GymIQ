import React, { useEffect, useRef, useState } from 'react';
import { track } from '../lib/acquisition.js';
import { afterAuth, authPath } from '../lib/offerIntent.js';
import { icons, cardsFree, cardsPaid, questions } from './planExamples.js';

function Icon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24"><path d={icons[name]} /></svg>;
}

function Record({ note, card, children, open }) {
  return <div className="bottomline">
    <span className="micro">{note}</span>
    <button onClick={() => open(card)}>{children}<Icon name="arrow"/></button>
  </div>;
}

function Bench({ open }) {
  const [end, setEnd] = useState(null);
  const [seconds, setSeconds] = useState(90);
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) clearInterval(id);
    }, 500);
    return () => clearInterval(id);
  }, [end]);

  return <>
    <div className="pair">
      <div><div className="eyebrow">Incline bench press</div>
        <div className="stats"><strong>60 <span>kg</span></strong><span className="cross">×</span><strong>9 <span>reps</span></strong></div>
      </div>
      <div className={end ? 'timer running' : 'timer'}><Icon name="timer"/>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</div>
    </div>
    <div className="pair">
      <p role="status">{!end ? 'Last session · 60 kg × 8' : seconds ? <><b className="live">Set logged</b> · +1 rep</> : 'Ready for set 2'}</p>
      <button className="inline" onClick={() => { setSeconds(90); setEnd(end ? null : Date.now()+90000); }}>
        <Icon name={end ? 'refresh' : 'check'}/>{end ? 'Reset' : 'Log set'}
      </button>
    </div>
    <Record open={open} note="Interactive demo" card={cardsFree[1]}>View records</Record>
  </>;
}

function Food({ open }) {
  const [count,setCount] = useState(1);
  const [saved,setSaved] = useState(false);
  function adjust(delta) { setSaved(false); setCount(count+delta); }
  return <>
    <div className="flex">
      <img className="thumb" src="/foods/Banana_on_dark_surface_9860a0d0.jpg" alt=""/>
      <div aria-live="polite"><h3>{count === 1 ? 'One banana' : count + ' bananas'}</h3>
        <p>Estimated {118*count} g · {105*count} kcal</p></div>
    </div>
    <div className="pair">
      <div className="qty">
        <button aria-label="Remove one banana" disabled={count===1} onClick={() => adjust(-1)}>−</button>
        <strong>{count}</strong>
        <button aria-label="Add one banana" disabled={count===5} onClick={() => adjust(1)}>+</button>
      </div>
      <button className="inline" onClick={() => setSaved(!saved)}><Icon name={saved ? 'check' : 'food'}/>{saved ? 'Logged · Undo' : 'Log food'}</button>
    </div>
    <Record open={open} note={saved ? 'Added to demo diary' : 'Food demo'} card={cardsFree[2]}>Food diary</Record>
  </>;
}

function Live() {
  const [swapped,setSwapped] = useState(false);
  return <>
    <div className="flex">
      <span className="mic" aria-hidden="true"><span className="wave">{[8,19,25,15,9].map(n => <i key={n} style={{height:n}}/>)}</span></span>
      <div><div className="eyebrow">Voice demo · Leg day</div>
        <div className="bubble" role="status">{swapped ? 'Goblet squats are in. The rest of Leg Day stays the same.' : '“The rack’s taken. Swap back squats for goblet squats.”'}</div>
      </div>
    </div>
    {swapped ? <div className="flex live"><Icon name="check"/><b>Goblet Squat</b><span className="micro">Ready for your next set</span></div>
      : <div className="swap"><span>Barbell Back Squat</span><Icon name="arrow"/><span>Goblet Squat</span></div>}
    <button className="inline" onClick={() => setSwapped(!swapped)}>
      <Icon name={swapped ? 'refresh':'check'}/>{swapped ? 'Replay demo' : 'Confirm swap'}
    </button>
  </>;
}

function Chat({ open }) {
  return <>
    <div className="flex"><span className="sym"><Icon name="chat"/></span>
      <div><div className="eyebrow">Chat demo</div><h3>What did I bench last time?</h3></div>
    </div>
    <p>You logged 60 kg for 8 reps on incline bench. Your heaviest set was 65 kg for 6.</p>
    <Record open={open} note="Example training history" card={cardsFree[1]}>See the record</Record>
  </>;
}

const freeTabs = [['gym','Workout',Bench],['food','Food diary',Food]];
const paidTabs = [['voice','Live Coach',Live],['chat','Chat Coach',Chat]];

function Demo({ paid, open }) {
  const tabs = paid ? paidTabs : freeTabs;
  const [selection,select] = useState(0);
  return <div className="demo" onClick={event => {
    if (event.target.closest('button')) void track('demo');
  }}>
    <div className="switch" role="group" aria-label="Interactive examples">
      {tabs.map(([icon,title],i) => <button key={icon} className="tab" aria-pressed={i===selection} onClick={() => select(i)}>
        <Icon name={icon}/>{title}
      </button>)}
    </div>
    {tabs.map(([icon,,Example],i) => <div key={icon} hidden={i!==selection}>
      <div className="sample pop"><Example open={open}/></div>
    </div>)}
  </div>;
}

function Review({ signedIn }) {
  return <>
    <div className="step"><Icon name="calendar"/>30 days · Intro price<strong>R100</strong></div>
    <div className="step"><Icon name="voice"/>20 Live Coach minutes per calendar month, counted in started minutes.</div>
    <div className="step"><Icon name="shield"/>Pay once via Yoco. Renew manually. No automatic debit.</div>
    <p className="small">{signedIn ? 'Review your membership before choosing a payment.' : 'Create an account or sign in, then review payment after setup. You can stay on Free.'}</p>
    <a className="action" href={signedIn ? afterAuth(true) : authPath(true,true)} onClick={() => track('cta')}>
      {signedIn ? 'Review membership' : 'Create account'}<Icon name="arrow"/>
    </a>
    {!signedIn && <a className="link" href={authPath(true)}>Sign in to upgrade</a>}
    <a className="link" href={signedIn ? '/workout' : authPath(false,true)} onClick={() => track('cta')}>Continue free</a>
  </>;
}

const brand = <b className="brand">GYM<i>IQ</i></b>;
function Plan({ paid, signedIn, compare }) {
  const cards = paid ? cardsPaid : cardsFree;
  const images = paid ? ['form-study','coach-garden','bowl','prep'] : ['back','arms','breakfast','core'];
  const scene = paid ? '/scenes/squat.webp' : '/scenes/chest.webp';
  const [card,setCard] = useState(null);
  const dialog = useRef(null);
  function open(example) {
    setCard(example);
    dialog.current.showModal();
    dialog.current.scrollTop = 0;
  }
  return <section className="plan-frame" aria-label={paid ? 'GymIQ Premium':'GymIQ Free'}>
    <div className={paid ? 'plan-page paid':'plan-page'}>
      <div className="hero">
        <img className="backdrop" alt="" src={scene}/><img className="scene" src={scene} alt=""/><div className="shade"/>
        <nav className="pair">
          <a href="/">{brand}</a>
          <a className="sign" href={signedIn ? afterAuth(paid) : authPath(paid)}>{signedIn ? 'Open app' : 'Sign in'}<Icon name="up"/></a>
        </nav>
        <div className="lead">
          <div className="tag">{paid ? 'GymIQ Premium' : 'GymIQ Free'}</div>
          <h1>{paid ? <>Change your plan.<span>Just ask.</span></> : <>Track your lifts.<span>Log your meals.</span></>}</h1>
          <p className="desknote">{paid ? 'Ask Live Coach to swap one exercise, review the change and pick up right where you left off.' : 'Your last set, your next workout and your food diary. All in one place, free on your phone.'}</p>
        </div>
      </div>
      <div className="main">
        <Demo paid={paid} open={open}/>
        <div className="offer">
          <div className="price">{paid ? 'R100 for 30 days' : 'Free to use. No card needed.'}</div>
          <p>{paid ? 'Includes Chat Coach, meal photo estimates and 20 Live Coach minutes per calendar month.' : 'Plan your week, track sets and rest times, and log food by voice or search.'}</p>
          {paid ? <button className="action" onClick={() => open(null)}>Review Premium<Icon name="arrow"/></button>
            : <a className="action" href={signedIn ? '/workout' : authPath(false,true)} onClick={() => track('cta')}>{signedIn ? 'Open GymIQ' : 'Start free'}<Icon name="arrow"/></a>}
          <div className="assure"><Icon name="shield"/>{paid ? 'Intro price · Renew manually · No auto debit' : 'Works in your browser · No download required'}</div>
        </div>
      </div>
      <div className="more">
        <div className="eyebrow">{paid ? 'Included with Premium':'Included free'}</div>
        <h2>{paid ? 'Meet your AI coach.' : 'Inside GymIQ Free.'}</h2>
        <div className="features">{cards.map(([id,title,sub],i) =>
          <button key={id} className="tile" onClick={() => open(cards[i])}>
            <div className="tilepic"><img loading="lazy" src={'/scenes/'+images[i]+'.webp'} alt=""/><span className="zoom"><Icon name="up"/></span></div>
            <h3>{title}</h3><p>{sub}</p>
          </button>)}</div>
        {questions(paid).map(([q,a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        <div className="other">
          <a href={paid ? '/start/free':'/start/premium'}>Explore GymIQ {paid ? 'Free':'Premium'} <Icon name="arrow"/></a>
          {!compare && <a href="/start/compare">Compare plans</a>}
        </div>
      </div>
      <footer className="pair">{brand}<span>South Africa · 18+ · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></span></footer>
      <dialog ref={dialog} aria-label={card ? card[1] : 'Review Premium'} onClick={event => {
        if (event.target !== dialog.current) return;
        const box = event.target.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.current.close();
      }}>
        <div className="pair"><div className="eyebrow">Inside GymIQ</div>
          <button className="x" aria-label="Close preview" onClick={() => dialog.current.close()}><Icon name="close"/></button>
        </div>
        <h2>{card ? card[1] : 'Review Premium'}</h2>
        {card ? <img className="result" alt={card[1]+' example screen'} src={'/tour/'+card[0]+'.webp'}/> : <Review signedIn={signedIn}/>}
      </dialog>
    </div>
  </section>;
}

export default function PlanPage({ variant, signedIn=false }) {
  const [selected,setSelected] = useState('free');
  const compare = variant === 'compare';
  useEffect(() => { void track('landing'); }, []);
  return <main className={compare ? 'plan-compare' : 'plan-single'} data-selected={selected}>
    {compare && <div className="plan-tabs" role="group" aria-label="Compare plans">
      {['free','premium'].map(id => <button key={id} aria-pressed={id===selected} onClick={() => setSelected(id)}>{id==='free' ? 'Free':'Premium'}</button>)}
    </div>}
    {['free','premium'].map(id => (compare || variant===id) &&
      <Plan key={id} paid={id==='premium'} signedIn={signedIn} compare={compare}/>)}
  </main>;
}
