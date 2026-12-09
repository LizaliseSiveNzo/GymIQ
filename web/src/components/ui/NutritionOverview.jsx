const format = value => Math.round(Number(value) || 0).toLocaleString();

export default function NutritionOverview({day, today, datePicker, weekStartDay, currentWeekStart, weekEnd, dateLabel, shiftWeek, busy, period, setPeriod, summary, guideKnown, dayMacros, macroTargets, onGoals}) {
  const periodName = period === 'day' ? 'Daily' : period === 'week' ? 'Week' : 'Month';
  const overviewTitle = period === 'day' ? `${day===today?'Today':dateLabel(day)} at a glance` : period === 'week' ? 'Week to date' : 'Month to date';
  const macros = [['Protein', dayMacros.protein, macroTargets.protein], ['Carbs', dayMacros.carbs, macroTargets.carbs], ['Fat', dayMacros.fat, macroTargets.fat]];
  return <section className="nutrition-overview" aria-labelledby="nutrition-overview-title">
    <div className="nutrition-overview-heading">
      <div><span className="nutrition-eyebrow">YOUR FOOD, IN FOCUS</span><h1 id="nutrition-overview-title">Calorie Bank</h1><p>A little clarity for every day.</p></div>
      <button type="button" className="nutrition-goals-link" onClick={onGoals}>Edit goals <span aria-hidden="true">↗</span></button>
    </div>

    <div className="nutrition-date-row">
      <nav className="nutrition-week-nav" aria-label="Food week">
        <button type="button" aria-label="Previous week" disabled={busy} onClick={()=>shiftWeek(-7)}>‹</button>
        <div><strong>{weekStartDay===currentWeekStart?'This week':'Selected week'}</strong><span>{dateLabel(weekStartDay)} – {dateLabel(weekEnd)}</span></div>
        <button type="button" aria-label="Next week" disabled={busy||weekStartDay>=currentWeekStart} onClick={()=>shiftWeek(7)}>›</button>
      </nav>
      {datePicker}
    </div>

    <div className="nutrition-balance">
      <div className="nutrition-balance-header"><div><span className="nutrition-eyebrow">YOUR CALORIE OVERVIEW</span><h2>{overviewTitle}</h2></div><span className="nutrition-estimate">ESTIMATES</span></div>
      <div className="nutrition-periods" role="group" aria-label="Food summary period">{['day','week','month'].map(p=><button type="button" className={period===p?'is-active':''} aria-pressed={period===p} key={p} onClick={()=>setPeriod(p)}>{p==='day'?'Day':p==='week'?'Week to date':'Month to date'}</button>)}</div>
      <div className="nutrition-numbers"><div><span>Food logged</span><strong>{format(summary.logged)}<small> kcal</small></strong></div><div><span>{periodName} guide{!guideKnown&&summary.guideDays>0?` · ${summary.guideDays} known days`:''}</span><strong>{summary.guideDays?format(summary.guide):'—'}<small>{summary.guideDays?' kcal':''}</small></strong></div></div>
      {guideKnown&&summary.guide>0&&<div className="nutrition-meter nutrition-calorie-meter" role="meter" aria-label={`${periodName} calories logged against guide`} aria-valuemin={0} aria-valuemax={summary.guide} aria-valuenow={Math.min(summary.logged,summary.guide)}><span style={{width:`${Math.min(100,summary.logged/summary.guide*100)}%`}}/></div>}
      <p className="nutrition-guide-note">{summary.guideDays ? 'A guide, not a limit. Your food log may be incomplete.' : 'Set a goal to see your estimated calorie guide.'}</p>
      <div className="nutrition-macros"><div className="nutrition-macros-heading"><div><span className="nutrition-eyebrow">THE DETAILS</span><h2>Daily nutrients</h2></div><span>For {day===today?'today':dateLabel(day)}</span></div>
      <div className="nutrition-macro-grid">{macros.map(([label,value,target])=><div className="nutrition-macro" key={label}><div className="nutrition-macro-label"><strong>{label}</strong><span>{format(value)}{target>0?` / ${format(target)}`:''} g</span></div>{target>0&&<div className="nutrition-meter" role="meter" aria-label={`${label} against suggested daily target`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(value,target)}><span style={{width:`${Math.min(100,value/target*100)}%`}}/></div>}</div>)}</div>
      <p className="nutrition-macro-note">Estimated from logged ingredients. Label-only entries may not include nutrients.{macroTargets.protein>0?' Suggested split: 25% protein · 45% carbs · 30% fat.':''}</p>
      </div>
    </div>
  </section>;
}
