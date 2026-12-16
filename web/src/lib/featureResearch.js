export const features=Object.freeze({
  "food": "Log food",
  "sets": "Log workout sets",
  "programme": "Build a workout programme",
  "schedule": "Edit training week",
  "meal_plan": "Save a meal schedule",
  "quick": "Log with Quick Command",
  "readiness": "Save a readiness check-in",
  "weight": "Save a weight check-in",
  "run": "Finish a run",
  "timer": "Start a timer or stopwatch",
  "rest": "Start a rest timer manually",
  "run_card": "Export a run card",
  "review": "Generate a basic review",
  "checkin": "Open weekly check-in",
  "view_records": "Exercise records",
  "view_history": "Workout history",
  "view_patterns": "Training patterns",
  "view_report": "Weekly report",
  "view_reviews": "Monthly and annual reviews",
  "view_analytics": "Training analytics",
  "view_partners": "Training partners",
  "view_achievements": "Achievements",
  "view_library": "Exercise library",
  "view_insights": "Insights",
  "view_health": "Health",
  "view_food_insights": "Food insights",
  "view_diary": "Food diary",
  "view_meal_plan": "Meal calendar",
  "view_adaptive": "Adaptive training review",
  "finish": "Finish a workout",
  "view_drills": "Morning Drills"
});

export const screens={
  '/workout/stats':'view_records','/workout/history':'view_history',
  '/workout/patterns':'view_patterns','/workout/report':'view_report',
  '/workout/reviews':'view_reviews','/workout/analytics':'view_analytics',
  '/workout/partners':'view_partners','/workout/achievements':'view_achievements',
  '/exercises':'view_library','/insight':'view_insights','/more/health':'view_health',
  '/coach/adaptive':'view_adaptive'
};

// Only the opt-in provider installs a receiver. Never queue past behaviour for later upload.
let receiver;
export function markFeature(key){
  if(Object.hasOwn(features,key))receiver?.(key);
}
export function listenForFeatures(send,now=()=>Date.now()){
  const days=new Map();
  const receive=key=>{
    const day=Math.floor((now()+7200000)/86400000);
    if(days.get(key)===day)return;
    days.set(key,day);
    Promise.resolve().then(()=>receiver===receive&&send(key)).then(ok=>{
      if(!ok&&days.get(key)===day)days.delete(key);
    }).catch(()=>days.delete(key));
  };
  receiver=receive;
  return ()=>{if(receiver===receive)receiver=null;};
}

export function rankFeatures(rows,metric='regular'){
  const metrics=[...new Set([metric,'regular','frequent','daily','users','user_days'])];
  return rows.filter(r=>Object.hasOwn(features,r.feature)&&r.users>=5).sort((a,b)=>{
    for(const field of metrics)if(a[field]!==b[field])return b[field]-a[field];
    return a.feature.localeCompare(b.feature);
  });
}
