import {authPath} from '../lib/offerIntent.js';
import AdConsent from './AdConsent.jsx';
import GuestDemo from './GuestDemo.jsx';
import CoachExample from './CoachExample.jsx';
import {track} from '../lib/acquisition.js';
import React, { useEffect, useRef, useState } from 'react';

import {AppleButton} from '../components/ui/AppleInstall.jsx';
import {appleInstallMode} from '../lib/appleInstall.js';
import {unifiedName,unifiedPath} from '../lib/androidInstaller.js';

const paths = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  go: 'M5 19 19 5M5 5h14v14',
  down: 'M12 4v16m-6-6 6 6 6-6',
  zoom: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  workout: 'M6 5v14M3 8v8M18 5v14m3-11v8M6 12h12',
  food: 'M3 11h18a9 9 0 0 1-18 0Zm5 10h8M7 7c0-2 2-2 2-4m4 4c0-2 2-2 2-4',
  coach: 'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
  progress: 'M4 19v-5m5 5V9m5 10v-7m5 7V4',
  check: 'm4 12 5 5L20 6',
};
function Icon({ name }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
function Brand() {
  return <a className="gi-brand" href="/" aria-label="GymIQ home">GYM<span>IQ</span></a>;
}
function Start({ children, premium=false }) {
  return <a className="gi-btn" href={authPath(premium,true)} onClick={()=>track('cta')}>{children}<Icon name="go"/></a>;
}
const features = [
  {
    id:'workout', title:'Workouts', heading:'Workout tracking',
    copy:'Follow your weekly programme or train freestyle. See each exercise in two positions, check your last set and log the next one. Use the rest timer between sets. Short on time? Pick three Morning Drills.',
    screens:[
      ['working-sets','Working sets','Incline barbell bench press with previous sets, completed reps and a running rest timer'],
      ['training-week','Weekly plan','A five-workout training week with two rest days and a push session up next'],
    ],
  },
  {
    id:'progress', title:'Records', heading:'Records and progress',
    copy:'Tap Records to see your heaviest set, most reps and last session without leaving your workout. In this example, the last session was 60 kg for 8 reps. The heaviest set was 65 kg for 6. You can also compare exercises that train the same muscles.',
    screens:[
      ['exercise-records','Personal records','Incline barbell bench press records open over the workout, with a 65 kg heaviest set and a 60 kg last session'],
    ],
  },
  {
    id:'food', title:'Calorie Bank', heading:'From plate to food diary',
    copy:'Search South African foods or scan a barcode for free. Premium can also estimate a meal from a photo. Check the portion and calorie estimate before saving. See how much protein, carbohydrate and fat you’ve logged today, then schedule meals you eat regularly.',
    screens:[
      ['calorie-bank','Food diary','The Calorie Bank shows calories and macros for beef sirloin and brown rice'],
      ['snap-a-meal','Snap a meal','A chicken thigh photo with a calorie estimate and an editable serving size before logging'],
    ],
  },
  {
    id:'coach', title:'AI coaching', heading:'Ask about your routine',
    copy:'With Premium, ask Chat Coach how your training week looks. In this example it spots a gap in lower-body training and suggests how to adjust the split. Prefer to talk? Open Live Coach for a voice conversation, with an optional camera where available.',
    screens:[
      ['chat-coach','Chat Coach','Chat Coach reviews a five-day routine and suggests balancing the training split'],
      ['live-coach','Live Coach','Live Coach connecting with controls for the microphone, camera and captions'],
    ],
  },
];

function FeatureTour() {
  const viewer = useRef(null);
  const [expanded, setExpanded] = useState(null);
  function enlarge(event, id, alt) {
    if (!viewer.current?.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setExpanded({id, alt});
    viewer.current.showModal();
    viewer.current.scrollTop = 0;
  }
  return <section className="gi-wrap gi-section" id="features" aria-labelledby="tour-heading">
    <div className="gi-tour">
      <div className="gi-kicker">Inside GymIQ</div>
      <h2 id="tour-heading">A closer look.</h2>
      <div className="gi-choices" role="group" aria-label="Explore GymIQ features">
        {features.map((item, i) => <React.Fragment key={item.id}>
          <input className="gi-radio" type="radio" name="tour" id={'tour-'+item.id} defaultChecked={i===0}/>
          <label className="gi-tab" htmlFor={'tour-'+item.id}><Icon name={item.id}/>{item.title}</label>
          <div className="gi-panel">
            <h3>{item.heading}</h3>
            <p>{item.copy}</p>
            <div className="gi-screens" role="group" aria-label={item.title+' screenshots'}>
              {item.screens.map(([id,label,alt], j) => <React.Fragment key={id}>
                {item.screens.length>1 && <>
                  <input className="gi-radio" type="radio" name={item.id+'-screen'} id={'screen-'+id} defaultChecked={j===0}/>
                  <label htmlFor={'screen-'+id}>{label}</label>
                </>}
                <figure className={'gi-visual gi-'+id}>
                  <img src={'/tour/'+id+'.webp'} width="1080" height="2119" loading="lazy" decoding="async" alt={alt}/>
                  <a className="gi-enlarge" href={'/tour/'+id+'.webp'} aria-label={'Enlarge '+label+' screenshot'}
                    onClick={event=>enlarge(event,id,alt)}><Icon name="zoom"/></a>
                </figure>
              </React.Fragment>)}
            </div>
          </div>
        </React.Fragment>)}
      </div>
    </div>
    <dialog ref={viewer} className="gi-viewer" aria-label="Enlarged screenshot"
      onClick={event=>{ if (event.target===event.currentTarget) event.currentTarget.close(); }}>
      <form method="dialog"><button aria-label="Close screenshot">×</button></form>
      {expanded && <img src={'/tour/'+expanded.id+'.webp'} width="1080" height="2119" alt={expanded.alt}/>}
    </dialog>
  </section>;
}

const questions = [
  ['What is GymIQ?', 'GymIQ is a workout tracker and calorie counter built for South Africa. Use it in your phone browser to plan training, record sets, log meals and see your progress. You can also add it to your home screen.'],
  ['What can I do with GymIQ Free?', 'Build and schedule workouts, track runs, plan meals, scan barcodes and review your progress for free. Premium adds AI coaching, meal photo scans, AI meal planning, AI reviews and fresh video and recipe searches.'],
  ['How much does GymIQ Premium cost?', 'The introductory price is R100 for 30 days. Longer plans cost R300 for 90 days, R600 for 180 days or R1,200 for 365 days. Pay through Yoco and renew manually. There is no automatic debit.'],
  ['How does food tracking work with South African meals?', 'Search the food database for local ingredients and products, or use Premium to estimate a meal from a photo. Check the serving size and adjust the entry to match your plate. Calories and macros are estimates.'],
  ['Can I use GymIQ at home?', 'Yes. Choose bodyweight movements, explore calisthenics skills or use Morning Drills. If you train in a gym, you can swap an exercise when the equipment you need is busy.'],
];
function Plan({ premium=false, items }) {
  return <article className={'gi-plan'+(premium?' gi-premium':'')}>
    <h3>{premium?'Premium':'Free'}</h3>
    <p><strong>{premium?'R100':'R0'}</strong> {premium?'for 30 days · Introductory price':'No subscription needed'}</p>
    <ul>{items.map(item=><li key={item}><Icon name="check"/>{item}</li>)}</ul>
    <Start premium={premium}>{premium?'Create account to upgrade':'Create a free account'}</Start>
  </article>;
}
export default function HomePage() {
  useEffect(()=>{ void track('landing'); },[]);
  const mode=appleInstallMode();
  const iphone=mode==='safari'||mode==='browser';
  const android=/Android/i.test(globalThis.navigator?.userAgent||'');
  return <div className="gi-home">
    <a className="gi-skip" href="#features">Skip to features</a>
    <header className="gi-hero">
      <img className="gi-cover" src="/discover/strength.webp" alt="" width="1600" height="900"/>
      <nav className="gi-wrap gi-nav" aria-label="Website">
        <Brand/>
        <div className="gi-links"><a href="#features">Features</a><a href="#plans">Pricing</a><a href="/insights">Insights</a><a href="#faq">FAQ</a>{mode==='other'&&<a href="#get-app">Get the app</a>}</div>
        <div className="gi-user"><a href="/login">Sign in</a><Start>Get started</Start></div>
      </nav>
      <div className="gi-wrap gi-intro">
        <div className="gi-pitch">
          <div className="gi-kicker">Built for South Africa</div>
          <h1>Your AI coach.<br/><em>In your corner.</em></h1>
          <p>Ask about your last set, check your squat on camera or snap a meal for a calorie estimate.</p>
          <div className="gi-actions"><Start>Start free</Start><a href="#try">Try a food search <Icon name="down"/></a></div>
          <small>Free workout and food tracking. No card needed.<br/>AI coaching and photo scans are Premium.</small>
          <AdConsent/>
          {iphone && <AppleButton className="apple-hero"/>}
        </div>
        <CoachExample/>
      </div>
    </header>
    <main>
      <GuestDemo/>
      {mode==='other'&&<section className="gi-wrap phone-install" id="get-app" aria-label="Get the GymIQ app">
        <img src="/apple-touch-icon.png?v=field" alt="" width="56" height="56"/>
        <div><h2>GymIQ on your phone</h2><p>Take your training and food diary with you.</p></div>
        <div className="phone-actions">
          {!android&&<AppleButton/>}
          <a onClick={()=>track('install')} href={unifiedPath} download={unifiedName}><Icon name="down"/>Download for Android</a>
        </div>
      </section>}
      <FeatureTour/>
      <section className="gi-read">
        <img src="/discover/mobility.webp" alt="" loading="lazy"/>
        <div className="gi-wrap"><div className="gi-kicker">GymIQ Insights</div>
          <h2>Between workouts.</h2>
          <p>Read about strength training, nutrition and recovery. Follow each article back to its original source.</p>
          <a href="/insights" className="gi-btn">Browse articles <Icon name="arrow"/></a>
        </div>
      </section>
      <section className="gi-wrap gi-section" id="plans">
        <div className="gi-kicker">Plans and pricing</div><h2>Start free. Choose later.</h2>
        <a className="gi-btn" href="/start/compare">Compare interactive demos <Icon name="arrow"/></a>
        <div className="gi-plans">
          <Plan items={['Personal workout programmes and schedules','GymIQ Run, rest timers and training partners','Exercise records, analytics and progress reports','Food diary, barcode lookup and meal plans','Quick commands, readiness and achievements']}/>
          <Plan premium items={['Everything in Free','Chat Coach and Live Coach with optional camera','Meal and food label photo scans','AI meal plans and personalised AI reviews','Fresh recipe and exercise video searches']}/>
        </div>
        <p className="gi-note">Renew manually through Yoco. No automatic debit. AI features and photo scans are subject to availability and usage limits.</p>
      </section>
      <section className="gi-wrap gi-section gi-faq" id="faq">
        <div><div className="gi-kicker">FAQ</div><h2>Good to know.</h2></div>
        <div>{questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
    </main>
    <footer><div className="gi-wrap"><Brand/><a href="/insights">Insights</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><span>© {new Date().getFullYear()} GymIQ · Lizalise Nzo</span></div></footer>
  </div>;
}
