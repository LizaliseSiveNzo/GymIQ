import {foodScene, sceneStyle} from '../../lib/scenes.js';
import {weekOf} from '../../lib/mealSchedule.js';
import CanopyLight from '../../shell/CanopyLight.jsx';
import './foodOverview.css';
import './foodCanopy.css';

const format = value => Math.round(Number(value) || 0).toLocaleString();
const shortDay = date => new Date(date+'T12:00:00').toLocaleDateString('en-ZA',{weekday:'short'});
const stamp = date => new Date(date+'T12:00:00').toLocaleDateString('en-ZA',{day:'numeric',month:'short'});

export default function NutritionOverview({day,today,days,busy,period,setPeriod,summary,guideKnown,dayMacros,macroTargets,onDate,onPlan,onAdd}){
  const progress=guideKnown&&summary.guide>0?Math.min(1,summary.logged/summary.guide):0;
  const left=summary.guide-summary.logged;
  const logged=format(summary.logged);
  return <section className="fuel-bank" style={sceneStyle(foodScene('home',day))} aria-label="Calorie overview">
    <div className="fuel-heading">
      <h1>Calorie view</h1>
      <select aria-label="Food summary period" value={period} onChange={event=>setPeriod(event.target.value)}>
        <option value="day">Day</option><option value="week">Week to date</option><option value="month">Month to date</option>
      </select>
    </div>
    <div className="fuel-week">
      {weekOf(day).map(date=>{
        const complete=days.some(record=>record.day===date&&record.complete);
        const future=date>today;
        return <button type="button" key={date} aria-pressed={day===date} disabled={busy}
          aria-label={shortDay(date)+' '+stamp(date)+(future?', plan meals':complete?', complete':'')}
          onClick={()=>future?onPlan(date):onDate(date)}>
          {shortDay(date)}<b>{Number(date.slice(-2))}</b>{complete&&<i aria-hidden="true">✓</i>}
        </button>
      })}
    </div>
    <div className="fuel-calendar-actions">
      <button disabled={busy} onClick={()=>onPlan(day)} type="button">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/>
        </svg>Meal plan · {stamp(day)}
      </button>
      {day!==today&&<button type="button" disabled={busy} onClick={()=>onDate(today)}>Today</button>}
    </div>
    <div className="fuel-summary">
      <div className="fuel-dial">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          {Array.from({length:60},(_,i)=><path key={i} d={i%5?'M60 1v2':'M60 1v4'} stroke={i%5?'#ccd9c5':'#708b69'} transform={'rotate('+i*6+' 60 60)'}/>)}
          <circle cx="60" cy="60" r="49" stroke="#e4edda" strokeWidth="8"/>
          <circle cx="60" cy="60" r="49" pathLength="100" stroke="var(--canopy-moss)" strokeWidth="8" strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100-progress*100} transform="rotate(-90 60 60)"/>
          {progress>0&&<circle cx="60" cy="11" r="4.3" fill="var(--canopy-sun)" stroke="#305d30" strokeWidth="2" transform={'rotate('+360*progress+' 60 60)'}/>}
        </svg>
        <span>Logged</span><strong style={{fontSize:'min('+Math.min(7.4,39/logged.length)+'cqw, 32px)'}}>{logged}</strong><span>kcal</span>
      </div>
      <div className="fuel-macros">
        {period!=='day'&&<small>Daily · {stamp(day)}</small>}
        {['protein','carbs','fat'].map(key=>{
          const grams=dayMacros[key],target=macroTargets[key];
          return <div key={key}><span>{key}<b>{format(grams)} g</b></span>
            {target>0&&<meter min="0" max={target} value={Math.min(grams,target)} aria-label={key+' · '+format(grams)+' of '+target+' g'}/>}
          </div>
        })}
      </div>
    </div>
    <div className="fuel-balance"><span>Guide · {summary.guideDays?format(summary.guide)+' kcal':'—'}</span>
      {guideKnown?<b>{format(Math.abs(left))} kcal {left<0?'above guide':'remaining'}</b>:<b>{summary.guideDays?summary.guideDays+' days with a guide':'No guide set'}</b>}
    </div>
    <button type="button" className="btn btn-primary fuel-add" disabled={busy} onClick={onAdd}><CanopyLight/><span aria-hidden="true">＋</span> Add food</button>
  </section>;
}

