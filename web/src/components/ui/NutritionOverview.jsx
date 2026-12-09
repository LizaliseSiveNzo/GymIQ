import './foodOverview.css';

const format = value => Math.round(Number(value) || 0).toLocaleString();
const addDays = (day, offset) => {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
};

export default function NutritionOverview({day, today, datePicker, weekStartDay, currentWeekStart, weekEnd, dateLabel, shiftWeek, busy, period, setPeriod, summary, guideKnown, dayMacros, macroTargets}) {
  const periodName = period === 'day' ? 'Daily' : period === 'week' ? 'Week' : 'Month';
  const macros = [['Protein', dayMacros.protein, macroTargets.protein], ['Carbs', dayMacros.carbs, macroTargets.carbs], ['Fat', dayMacros.fat, macroTargets.fat]];
  const weekDays=Array.from({length:7},(_,i)=>addDays(weekStartDay,i));
  const pct=guideKnown&&summary.guide>0?Math.round(summary.logged/summary.guide*100):null;
  return <section className="nutrition-overview" aria-labelledby="nutrition-overview-title">
    <nav className="nutrition-week-nav" aria-label="Food week">
      <button type="button" className="nutrition-week-arrow" aria-label="Previous week" disabled={busy} onClick={()=>shiftWeek(-7)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m0 0 6-6m-6 6 6 6"/></svg></button>
      <div><strong>{weekStartDay===currentWeekStart?'This week':'Selected week'}</strong><span>{dateLabel(weekStartDay)} – {dateLabel(weekEnd)}</span></div>
      <button type="button" className="nutrition-week-arrow" aria-label="Next week" disabled={busy||weekStartDay>=currentWeekStart} onClick={()=>shiftWeek(7)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m0 0-6-6m6 6-6 6"/></svg></button>
    </nav>
    <div className="nutrition-balance">
      <div className="nutrition-balance-header"><h1 id="nutrition-overview-title">Calorie Overview</h1></div>
      <div className="nutrition-week-calendar">
        <div className="nutrition-week-days" aria-hidden="true">{weekDays.map((date,i)=><div className={`nutrition-week-day${date===day?' is-selected':''}`} key={date}><span>{['M','T','W','T','F','S','S'][i]}</span><strong>{Number(date.slice(-2))}</strong><small>{date===day?'•':' '}</small></div>)}</div>
        {datePicker}
      </div>
      <div className="nutrition-periods" role="group" aria-label="Food summary period">{['day','week','month'].map(p=><button type="button" className={period===p?'is-active':''} aria-pressed={period===p} key={p} onClick={()=>setPeriod(p)}>{p==='day'?'Day':p==='week'?'Week to date':'Month to date'}</button>)}</div>
      <div className="nutrition-numbers"><div><span>Food logged</span><strong>{format(summary.logged)}<small> kcal</small></strong></div><div><span>{periodName} guide{!guideKnown&&summary.guideDays>0?` · ${summary.guideDays} known days`:''}</span><strong>{summary.guideDays?format(summary.guide):'—'}<small>{summary.guideDays?' kcal':''}</small></strong></div></div>
      {pct!==null&&<><div className="nutrition-meter nutrition-calorie-meter" role="meter" aria-label={`${periodName} calories logged against guide`} aria-valuemin={0} aria-valuemax={summary.guide} aria-valuenow={Math.min(summary.logged,summary.guide)}><span style={{width:`${Math.min(100,pct)}%`}}/></div><div className="nutrition-guide-difference"><span>{format(Math.abs(summary.guide-summary.logged))} kcal {summary.logged>summary.guide?'above':'between food and'} guide</span><span>{pct}%</span></div></>}
      <div className="nutrition-macros"><div className="nutrition-macros-heading"><h2>Daily nutrients</h2></div>
        <div className="nutrition-macro-grid">{macros.map(([label,value,target])=><div className="nutrition-macro" key={label}><div className="nutrition-macro-label"><strong>{label}</strong><span>{format(value)}{target>0?` / ${format(target)}`:''} g</span></div>{target>0&&<div className="nutrition-meter" role="meter" aria-label={`${label} against suggested daily target`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(value,target)}><span style={{width:`${Math.min(100,value/target*100)}%`}}/></div>}</div>)}</div>
      </div>
    </div>
  </section>;
}

