import FoodPicker from './FoodPicker.jsx';
import MealPicker from './MealPicker.jsx';
import './mealEditor.css';

// The parent owns the draft, validation and offline queue. This view never logs
// anything until the user submits the form.
export default function MealEditor({planning=false,card,foods,meals,busy,online,day,estimate,onPatch,onLog,onSave,onFavourite,onTemplate,onCancel}) {
 const items=Array.isArray(card.items)?card.items:[];
 const updateItem=(index,patch)=>onPatch({items:items.map((item,i)=>i===index?{...item,...patch}:item)});
 const selectFood=(index,id)=>{
  const food=foods.find(item=>item.id===id);
  const next=items.map((item,i)=>i===index?{...item,food_id:id,grams:item.grams||food?.portion_grams||100}:item);
  const patch={items:next};
  const previous=foods.find(item=>item.id===items[index]?.food_id);
  if(index===0&&food&&(!card.name.trim()||card.name===previous?.name))patch.name=food.name;
  onPatch(patch);
 };
 const pickMeal=id=>{
  const meal=meals.find(item=>item.id===id);
  if(meal)onPatch({name:meal.name,items:meal.items.map(item=>({...item})),manual:false,kcal:'',product_macros:null});
 };
 return <div className="meal-editor">
  <div className="meal-editor-heading"><div><h2>{planning?'Edit '+card.slot:card.eaten?'Edit meal':'Add food'}</h2><span>{day}</span></div><button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button></div>
  <form className="nutrition-form" onSubmit={event=>{event.preventDefault();if(planning||card.eaten)onSave();else onLog();}}>
   {planning?<><label>Meal name<input required maxLength="100" value={card.name} onChange={event=>onPatch({name:event.target.value})}/></label>
    <MealPicker meals={meals} onPick={pickMeal}/></>:<label className="meal-editor-slot">Meal<select value={card.slot} onChange={event=>onPatch({slot:event.target.value})}>{['breakfast','lunch','snack','dinner'].map(slot=><option value={slot} key={slot}>{slot[0].toUpperCase()+slot.slice(1)}</option>)}</select></label>}
   {card.manual?<div className="meal-editor-manual"><label>Food name<input required maxLength="100" value={card.name} onChange={event=>onPatch({name:event.target.value})}/></label><label>Calories<input type="number" inputMode="numeric" min="1" max="10000" step="1" required value={card.kcal} onChange={event=>onPatch({kcal:event.target.value})}/></label>{card.product_macros!=null&&<><p className="subtle">For the amount eaten, adjust calories and nutrients separately. Leave unknown values blank.</p><div className="nutrition-fields">{['protein','carbs','fat'].map(key=><label key={key}>{key[0].toUpperCase()+key.slice(1)} · g<input type="number" inputMode="decimal" min="0" max="3000" step="any" value={card.product_macros[key]??''} onChange={event=>onPatch({product_macros:{...card.product_macros,[key]:event.target.value}})}/></label>)}</div></>}</div>:<>
    <div className="meal-editor-items">{items.map((item,index)=><div className="meal-editor-item" key={index}>
     <div className="meal-editor-food"><span>{items.length===1?'Food':`Ingredient ${index+1}`}</span><FoodPicker foods={foods} value={item.food_id} initialOpen={!item.food_id} onChange={id=>selectFood(index,id)}/></div>
     <label>Grams<input type="number" inputMode="decimal" step="0.1" min="1" max="1500" required value={item.grams} onChange={event=>updateItem(index,{grams:event.target.value})}/></label>
     {items.length>1&&<button type="button" className="meal-editor-remove" aria-label={`Remove ingredient ${index+1}`} onClick={()=>onPatch({items:items.filter((_,i)=>i!==index)})}>×</button>}
    </div>)}</div>
    <button type="button" className="meal-editor-add" disabled={items.length>=30} onClick={()=>onPatch({items:[...items,{food_id:'',grams:''}]})}>+ Add another ingredient</button>
   </>}
   <div className="meal-editor-estimate" aria-live="polite"><span>Estimated total</span><strong>{estimate}</strong></div>
   <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{planning?'Apply to plan':card.eaten?'Save meal':'Log food'}</button>
   {!planning&&<details className="meal-editor-more"><summary>More options</summary>
    {!card.manual&&<label>Meal name<input maxLength="100" value={card.name} onChange={event=>onPatch({name:event.target.value})}/></label>}
    <label className="nutrition-check"><input type="checkbox" checked={card.manual} onChange={event=>onPatch(event.target.checked?{manual:true}:{manual:false,product_macros:null,items:items.length?items:[{food_id:'',grams:''}]})}/><span>Enter calories from a label</span></label>
    <MealPicker meals={meals} onPick={pickMeal}/>
    <div className="meal-editor-secondary"><button type="button" className="btn btn-secondary" disabled={busy} onClick={onSave}>Keep in meal builder</button><button type="button" className="btn btn-ghost" disabled={busy||!online||card.product_macros!=null} onClick={onFavourite}>Save to favourites</button>{!card.manual&&<button type="button" className="btn btn-ghost" disabled={busy||!online||card.product_macros!=null} onClick={onTemplate}>Save as template</button>}</div>
    {card.product_macros!=null&&<p className="subtle">Product nutrients can't yet be saved to favourites. Find this food under Recent instead.</p>}
   </details>}
  </form>
 </div>;
}
