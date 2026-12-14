import React, { useState } from 'react';

const signup = '/login?mode=register';
const paths = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  go: 'M5 19 19 5M5 5h14v14',
  down: 'M12 4v16m-6-6 6 6 6-6',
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
function Start({ children }) {
  return <a className="gi-btn" href={signup}>{children}<Icon name="go"/></a>;
}
const features = [
  {
    id:'workout', title:'Workout tracking', label:'Exercise preview', name:'Barbell bench press',
    copy:'Train freestyle or build a programme around your goals, schedule and equipment. See both positions of an exercise, log each set and start a rest timer. Short on time? Pick three Morning Drills.',
    image:'/exercises/1fd1383d-81c4-40ad-b036-703444508cd8-8638660383.webp',
    alt:'Two positions of a barbell bench press with the chest muscles highlighted',
  },
  {
    id:'food', title:'Calorie Bank', label:'Nutrition', name:'Plan your next meal',
    copy:'Search South African foods, scan a barcode or snap a meal. Check the portion and calorie estimate before saving. Track protein, carbs and fat, then schedule meals you eat regularly.',
    image:'/discover/nutrition.webp', alt:'Two people sharing fruit after a workout',
  },
  {
    id:'coach', title:'AI coaching', label:'Live Coach', name:'Ask while you train',
    copy:'Ask how to adapt a workout or plan a meal. Chat by text or talk to Live Coach with an optional camera where available. Review suggested changes before saving them.',
    image:'/canopy.webp', alt:'An athlete on a sunlit indoor track',
  },
  {
    id:'progress', title:'Records and progress', label:'Example workout', name:'Dumbbell curl',
    copy:'Tap Records during a workout to check your heaviest set, most reps and past sessions. Compare exercises that train the same muscles, then return to the set you were logging. Premium adds training analytics.',
    image:'/discover/strength.webp', alt:'A lifter doing dumbbell curls',
  },
];

function FeatureTour() {
  const [current, select] = useState(0);
  const feature = features[current];
  return <section className="gi-wrap gi-section gi-tour" id="features" aria-labelledby="tour-heading">
    <div>
      <div className="gi-kicker">Inside GymIQ</div>
      <h2 id="tour-heading">A closer look.</h2>
      {features.map((item, i) => <details className="gi-feature" key={item.id} name="tour"
        open={current===i} onToggle={event=>{ if (event.currentTarget.open) select(i); }}>
        <summary><Icon name={item.id}/>{item.title}</summary>
        <p>{item.copy}</p>
      </details>)}
    </div>
    <figure className={'gi-visual gi-'+feature.id} key={feature.id}>
      <img src={feature.image} alt={feature.alt} loading="lazy" decoding="async"/>
      <figcaption><small>{feature.label}</small><strong>{feature.name}</strong></figcaption>
      {feature.id==='progress' && <div className="gi-lifts">Last session <b>12 kg × 10</b>Most reps <b>10 kg × 12</b></div>}
    </figure>
  </section>;
}

const questions = [
  ['What is GymIQ?', 'GymIQ is a workout tracker and calorie counter built for South Africa. Use it in your phone browser to plan training, record sets, log meals and see your progress. You can also add it to your home screen.'],
  ['Can I keep using GymIQ after the trial?', 'Yes. You get seven days of Premium without a card. If you choose not to pay, freestyle workouts, history, exercise records and manual food logging stay free.'],
  ['How much does GymIQ Premium cost?', 'The introductory price is R100 for 30 days. Longer plans cost R300 for 90 days, R600 for 180 days or R1,200 for 365 days. Pay through Yoco and renew manually. There is no automatic debit.'],
  ['How does food tracking work with South African meals?', 'Search the food database for local ingredients and products, or use a photo to estimate a meal. Check the serving size and adjust the entry to match your plate. Calories and macros are estimates.'],
  ['Can I use GymIQ at home?', 'Yes. Choose bodyweight movements, explore calisthenics skills or use Morning Drills. If you train in a gym, you can swap an exercise when the equipment you need is busy.'],
];
function Plan({ premium=false, items }) {
  return <article className={'gi-plan'+(premium?' gi-premium':'')}>
    <h3>{premium?'Premium':'Free'}</h3>
    <p><strong>{premium?'R100':'R0'}</strong> {premium?'for 30 days · Introductory price':'No subscription needed'}</p>
    <ul>{items.map(item=><li key={item}><Icon name="check"/>{item}</li>)}</ul>
    <Start>{premium?'Try Premium for 7 days':'Create a free account'}</Start>
  </article>;
}
export default function HomePage() {
  return <div className="gi-home">
    <a className="gi-skip" href="#features">Skip to features</a>
    <header className="gi-hero">
      <img className="gi-cover" src="/discover/strength.webp" alt="" width="1600" height="900"/>
      <nav className="gi-wrap gi-nav" aria-label="Website">
        <Brand/>
        <div className="gi-links"><a href="#features">Features</a><a href="#plans">Pricing</a><a href="/insights">Insights</a><a href="#faq">FAQ</a></div>
        <div className="gi-user"><a href="/login">Sign in</a><Start>Get started</Start></div>
      </nav>
      <div className="gi-wrap gi-intro">
        <div className="gi-kicker">Built for South Africa</div>
        <h1>What did you lift<br/><em>last time?</em></h1>
        <p>Check your previous sets without leaving your workout. GymIQ helps you plan your training with an AI coach and track calories in South African meals.</p>
        <div className="gi-actions"><Start>Start free</Start><a href="#features">Explore features <Icon name="down"/></a></div>
        <small>7 days of Premium free · No card needed</small>
        <aside className="gi-record" aria-label="Example exercise record">
          <div><small>Dumbbell curl · Example</small><strong>12 kg <span>× 10 reps</span></strong></div>
          <svg width="102" height="48" viewBox="0 0 102 48" fill="none" aria-hidden="true"><path d="M2 41 20 31 35 35 55 19 71 23 94 7" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round"/><circle cx="94" cy="7" r="7" fill="currentColor" opacity=".24"/><circle cx="94" cy="7" r="3.5" fill="currentColor"/></svg>
        </aside>
      </div>
    </header>
    <main>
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
        <div className="gi-plans">
          <Plan items={['Freestyle workouts and rest timers','Exercise records and history','Food diary and calorie targets','Up to 3 meal photo scans a day']}/>
          <Plan premium items={['Everything in Free','Personal workout programmes','Daily meal plans and AI coaching','Advanced training analytics']}/>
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
