import {diaryMatches} from './foodSearch.js';
const reads = {programme:'get_training_data',training:'get_training_data',nutrition:'get_nutrition_data',diary:'get_food_diary'};
const edits = {add:'add_workout_exercise',replace:'replace_workout_exercise',remove:'remove_workout_exercise',targets:'change_workout_targets'};
const words = s => String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(/ +/).filter(Boolean);
const text = {type:'string'};
const descriptions = {
  draft_meal:'Save a meal recipe for review, without logging intake.',
  draft_meal_plan:'Draft four meals for today using the saved goal.',
  log_food:'Log food already eaten today.',
  remove_logged_food:'Remove one explicitly identified entry after reading the diary.',
  replace_planned_meal:'Replace one planned meal.',
  draft_workout:'Draft a full replacement only if requested.',
  create_workout_day:'Add one day to the current programme.',
  rename_workout_day:'Rename one day using allowed focus areas.'
};

export function focusedTools(tools){
  const functions=tools.flatMap(t=>t.functionDeclarations||[]);
  const changes=functions.filter(f=>Object.values(edits).includes(f.name));
  const declarations=functions.filter(f=>f.name==='get_food_diary'||![...Object.values(reads),...Object.values(edits)].includes(f.name))
    .map(f=>({...f,description:descriptions[f.name]||f.description}));
  declarations.push({
    name:'search_catalogue',description:'Look up exercises or foods by name, muscle or equipment. For food logging search short names without quantities. Check preparation and portions. Food values per 100g.',
    parameters:{type:'object',properties:{kind:{type:'string',enum:['exercises','foods']},terms:{type:'array',items:text}},required:['kind','terms']}
  },{
    name:'read_records',description:'training = completed workout names, exercises and sets. nutrition = food logging patterns including partial days, complete-day intake. programme = planned workout IDs for editing. schedule = next 14 days. Use last_week for last calendar week. One specific exercise name as query gives exact sets. lifetime needs an exercise. For month use any YYYY-MM-DD in it.',
    parameters:{type:'object',properties:{
      area:{type:'string',enum:['training','nutrition','programme','schedule']},
      period:{type:'string',enum:['last_week','this_week','last_7','last_30','month','day','lifetime']},
      details:{type:'string',enum:['summary','progress','records']},query:text,day:text
    },required:['area']}
  });
  if(changes.length===4)declarations.push({
    name:'schedule_workout',description:'Propose a workout date after checking schedule. Exact workout name, original date if assigned, target date YYYY-MM-DD. Default repeat false for this week. True only on explicit request for weekly repetition starting this or next week. Requires confirmation.',
    parameters:{type:'object',properties:{workout:text,from:text,date:text,repeat:{type:'boolean'}},required:['workout','date','repeat']}
  },{
    name:'edit_exercise',description:'Programme only. Add needs programme_day_id, other changes need programme_exercise_id. For add/replace include exercise_id, sets, rep_min, rep_max and rest_seconds.',
    parameters:{type:'object',properties:{action:{type:'string',enum:Object.keys(edits)},...Object.assign({},...changes.map(f=>f.parameters.properties))},required:['action']}
  });
  return [{functionDeclarations:declarations}];
}

export function routePilotCall(fc,args,workout){
  if(fc.name==='read_records'){
    const name=Object.hasOwn(reads,args.area)&&reads[args.area];
    if(!name)return null;
    return {name,args:name==='get_food_diary'?{day:args.day}:{}};
  }
  if(fc.name==='edit_exercise'){
    const {action,...values}=args;
    if(workout||!Object.hasOwn(edits,action))return null;
    return {name:edits[action],args:values};
  }
  return {name:fc.name,args};
}

export function catalogueMatches(library,{kind,terms}){
  if(!['foods','exercises'].includes(kind)||!library?.[kind]||!Array.isArray(terms))return {error:'Catalogue unavailable or invalid search.'};
  if(kind==='foods')return diaryMatches(library.foods,terms);
  const results=new Map();
  for(const term of terms.slice(0,12)){
    const tokens=words(term).slice(0,6);
    if(!tokens.length)continue;
    const matches=library[kind].map(row=>{
      const title=words(row.name);
      const extras=words([row.equipment,row.muscle,row.movement].join(' '));
      const score=tokens.reduce((sum,t)=>sum+(title.includes(t)?4:title.some(w=>w.startsWith(t))?3:extras.some(w=>w.startsWith(t))?1:0),0);
      return {row,score};
    }).filter(m=>m.score>0).sort((a,b)=>b.score-a.score);
    for(const {row} of matches.slice(0,terms.length>4?1:3))results.set(row.id,row);
  }
  return {matches:[...results.values()],note:'Use exact IDs. Refine the query if needed.'};
}

// Keep programme IDs for edits. Never return the entire training history for a simple question.
export function recordExcerpt(data,{area,query,day}){
  if(area==='diary'||data.error)return data;
  const {coverage,status}=data;
  const base={day:data.day,coverage,status};
  if(area==='training'){
    const t=data.training||{},p=data.current_programme;
    const terms=words(query);
    const match=value=>terms.every(t=>words(value).some(w=>w.startsWith(t)));
    const days=(p?.days||[]).map(d=>{
      const all=(d.programme_exercises||[]);
      const selected=terms.length?(match(d.name||d.label)?all:all.filter(e=>match(e.name))):[];
      return {id:d.id,name:d.name||d.label,exercises:terms.length?selected:all.map(e=>({id:e.id,name:e.name}))};
    });
    return {...base,programme:p&&{id:p.id,goal:p.goal,days},
      finished_last7:t.finished_sessions_loaded_last7,finished_28d:t.finished_sessions_loaded_28d,
      weekly:t.weekly_sessions?.slice(-4),sets_28d:t.primary_muscle_working_sets,
      selected_history:terms.length?t.exercises?.filter(e=>match(e.exercise)).slice(0,3):[],
      recent:t.sessions?.slice(0,3).map(s=>({day:s.day,duration_minutes:s.duration_minutes})),
      scope:'Selected synced data. Query a specific exercise for recent sets. No match does not imply zero.'};
  }
  const n=data.nutrition||{},w=data.weight||{};
  return {...base,goal:data.goal,weight:{recent7:w.recent7_average_kg,previous7:w.previous7_average_kg,latest:w.checkins?.slice(0,3)},
    average_complete_days:n.average_kcal_complete_days_only,complete_days:n.days_marked_complete,
    days:day?n.days?.filter(d=>d.day===day):n.days?.slice(-7),
    plan_today_not_intake:n.todays_plan_not_intake?.meals?.map(({name,kcal,slot})=>({name,kcal,slot})),
    meals:n.recent_logged_meals?.filter(m=>m.day===(day||data.day)).slice(0,8).map(({name,slot,logged_kcal})=>({name,slot,logged_kcal}))};
}
