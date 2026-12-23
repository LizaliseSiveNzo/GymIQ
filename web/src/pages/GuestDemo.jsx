import React, {useRef, useState} from 'react';
import {track} from '../lib/acquisition.js';

const examples = ['One banana','200 g cooked rice','Two boiled eggs'];

export default function GuestDemo() {
  const [query,setQuery] = useState('');
  const [response,setResponse] = useState(null);
  const [pending,setPending] = useState(false);
  const version = useRef(0);

  async function tryFood(text) {
    if (!text.trim()) return;
    const run = ++version.current;
    setQuery(text);
    setPending(true);
    setResponse(null);
    void track('demo');
    try {
      // Only load the catalogue on demand. Never call the diary write path.
      const {prepareQuickCommand} = await import('../lib/quickCommand.js');
      if (run !== version.current) return;
      const result = prepareQuickCommand(text);
      if (result.options?.length && (result.grams || result.ml)) {
        setResponse(result);
        void track('result');
      } else {
        setResponse({message:'Try a food with a portion, like “one banana” or “100 g oats”.'});
      }
    } catch {
      if (run === version.current) setResponse({message:'Couldn’t load the food list. Check your connection and try again.'});
    } finally {
      if (run === version.current) setPending(false);
    }
  }

  return <section id="try" className="gi-wrap gi-guest" aria-labelledby="guest-heading">
    <div>
      <div className="gi-kicker">Try Calorie Bank</div>
      <h2 id="guest-heading">What’s in <em>your lunch?</em></h2>
      <p>Type a food and portion for a quick estimate. No account needed. Your search stays on this device.</p>
    </div>
    <div>
      <form action="#try" onSubmit={e=>{e.preventDefault();tryFood(query);}}>
        <input aria-label="Food and portion" autoComplete="off" maxLength={100} placeholder="e.g. 150 g chicken breast" value={query} onChange={e=>{
          version.current++;
          setPending(false);
          setResponse(null);
          setQuery(e.target.value);
        }}/>
        <button type="submit" disabled={!query.trim() || pending}>Check</button>
      </form>
      <div className="gi-examples">{examples.map(text=>
        <button key={text} onClick={()=>tryFood(text)}>{text}</button>
      )}</div>
      <div role="status">
        {pending && 'Looking up food…'}
        {response?.message && !response.options && <p>{response.message}</p>}
        {response?.options && <>
          <small>{response.estimatedPortion?'Estimated serving':'Estimate'} · {response.grams || response.ml} {response.ml?'ml':'g'}</small>
          {response.options.slice(0,3).map(food=>
            <div className="gi-nutrients" key={food.id}>
              <b>{food.name}</b><strong>{food.kcal} kcal</strong>
              <small>Protein {food.protein} g · Carbs {food.carbs} g · Fat {food.fat} g</small>
            </div>
          )}
          <a className="gi-btn" href="/login?mode=register" onClick={()=>track('cta')}>Start a free food diary</a>
        </>}
      </div>
    </div>
  </section>;
}
