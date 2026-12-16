import {Link} from 'react-router-dom';
import { Fragment, useMemo, useState } from 'react';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import { SLOTS, WEEKLY_PLANS, mealTotals, planMatchesDiet } from '../../../../supabase/functions/_shared/nutrition/planner.js';
import FoodImage from './FoodImage.jsx';

const foodNames = new Map(foods.map(food => [food.id, food.name]));
const format = value => Math.round(Number(value) || 0).toLocaleString();

function presetCalories(preset) {
  return SLOTS.reduce((total, slot) => {
    try { return total + mealTotals(preset.meals[slot].items, foods).kcal; }
    catch { return total; }
  }, 0);
}

function WeeklyPlans({ defaultPlan, disabled, onApply, onSetDefault }) {
  // Avoid building every recipe and calculating its totals on diary edits.
  const [open, setOpen] = useState(false);
  const plans = useMemo(() => open
    ? WEEKLY_PLANS.map(preset => ({ ...preset, calories: presetCalories(preset) }))
    : [], [open]);

  return (
    <details className="mf-card" style={{ marginTop: 12 }} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>Weekly plans</summary>
      <p className="subtle">Choose a preset to review its meals.</p>
      {plans.map(preset => {
        const isDefault = preset.id === defaultPlan;
        return (
          <div className="mf-card" key={preset.id} style={{ marginTop: 8 }}>
            <div className="row between">
              <strong>{preset.name}</strong>
              {isDefault && <span className="badge badge-neutral">Your default</span>}
            </div>
            <p className="subtle" style={{ margin: '4px 0' }}>{preset.description}</p>
            <p className="subtle">≈ {format(preset.calories)} kcal/day</p>
            <ul style={{ fontSize: 13, margin: '6px 0' }}>
              {SLOTS.map(slot => {
                const meal = preset.meals[slot];
                return <li key={slot}><b>{slot}</b>: {meal.name} — {meal.items.map(item => item.grams + 'g').join(' + ')}</li>;
              })}
            </ul>
            <div className="launch-actions">
              <button className="btn btn-primary" disabled={disabled} onClick={() => onApply(preset.id)}>Use preset</button>
              {onSetDefault&&<button className="btn btn-secondary" disabled={disabled} onClick={() => onSetDefault(preset.id)}>
                {isDefault ? 'Keep as default' : 'Set as daily default'}
              </button>}
            </div>
          </div>
        );
      })}
    </details>
  );
}

function PlannedMeal({ meal, busy, canShuffle, onShuffle, onReview, onAdjust, allowLog }) {
  return (
    <article className="nutrition-meal">
      <div className="nutrition-meal-heading">
        <span className="nutrition-eyebrow">{meal.slot}</span>
        <button className="btn btn-ghost nutrition-shuffle-one" aria-label={`Shuffle ${meal.slot}`}
          disabled={!canShuffle} onClick={() => onShuffle(meal.slot)}>↻ Shuffle</button>
      </div>
      <h3>{meal.name}</h3>
      <strong>{format(meal.kcal)} <small>kcal</small></strong>
      <p className="subtle">{format(meal.protein)} g protein · {format(meal.carbs)} g carbs · {format(meal.fat)} g fat</p>
      <div className="nutrition-meal-thumbs">
        {meal.items.map((item, index) => <FoodImage key={index} foodId={item.food_id} />)}
      </div>
      <details>
        <summary>Ingredients & portions</summary>
        <ul>
          {meal.items.map((item, index) => (
            <li className="nutrition-food-row" key={index}>
              <FoodImage foodId={item.food_id} />
              <span>{format(item.grams)} g {foodNames.get(item.food_id)}</span>
            </li>
          ))}
        </ul>
        {meal.preparation && <p>{meal.preparation}</p>}
      </details>
      <div className="nutrition-plan-actions">
        {allowLog&&<button type="button" className="btn btn-primary" disabled={busy} onClick={() => onReview(meal)}>Log meal</button>}
        {onAdjust&&<button type="button" className="btn btn-secondary" disabled={busy} onClick={() => onAdjust(meal)}>Adjust</button>}
      </div>
    </article>
  );
}

export default function NutritionPlan({
  premium=false, goal, plan, isToday, calendar, allowLog=true, busy, onGenerate, onApply, onSetDefault, onShuffle, onReview, onAdjust,
}) {
  const { diet, excludes, default_plan: defaultPlan } = goal?.settings || {};
  const compatible = useMemo(() => !plan || planMatchesDiet(plan.plan, foods, diet, excludes),
    [plan, diet, excludes]);
  const canChangePlan = isToday && !busy;
  const targetChanged = goal?.result?.target != null && plan?.target !== goal.result.target;

  return (
    <section className="mf-card nutrition-plan-section">
      {!calendar&&<div className="section-heading"><h2>Meal plan</h2></div>}
      {goal && isToday && (
        <div className="launch-actions">
          <button className="btn btn-primary" disabled={busy} onClick={() => onGenerate(false)}>Build basic plan</button>
          {premium?<button className="btn btn-secondary" disabled={busy} onClick={() => onGenerate(true)}>Build with AI</button>:<Link className="btn btn-secondary" to="/more?upgrade=1#membership">Build with AI · Premium</Link>}
        </div>
      )}
      {!plan && defaultPlan && isToday && (
        <button className="btn btn-secondary" disabled={busy} onClick={() => onApply(defaultPlan)} style={{ marginTop: 12 }}>
          Use your default plan
        </button>
      )}
      {isToday&&<WeeklyPlans defaultPlan={defaultPlan} disabled={!canChangePlan} onApply={onApply} onSetDefault={onSetDefault} />}
      {!compatible && (
        <p className="nutrition-notice">This saved plan does not match your meal preference. Rebuild the plan for the updated choices. Your logged food stays unchanged.</p>
      )}
      {plan && compatible && (
        <>
          {targetChanged && <p className="subtle">Your guide has changed; rebuild the plan.</p>}
          <div className="nutrition-plan-grid">
            {plan.plan.map((meal, index) => (
              <Fragment key={meal.slot}>
                <PlannedMeal meal={meal} busy={busy} canShuffle={canChangePlan&&!!goal} allowLog={allowLog}
                  onShuffle={onShuffle} onReview={onReview} onAdjust={isToday?onAdjust:null} />
                {index === 1 && (
                  <div className="nutrition-shuffle-center">
                    <button className="btn btn-primary" disabled={!canChangePlan} onClick={() => onShuffle('all')}>
                      ↻ Shuffle all meals
                    </button>
                  </div>
                )}
              </Fragment>
            ))}
          </div>
        </>
      )}
      {!calendar && !plan && !goal && <p className="subtle">Save your goal above to generate a plan. The meal builder below works without a goal.</p>}
    </section>
  );
}
