// Owner-only in-memory trace. No recording, browser persistence or automatic upload.
export function traceEvent(call,kind,text,now=Date.now()){
  const trace=call?.trace;
  if(!trace||!text||trace.truncated)return;
  const ms=Math.max(0,now-call.start);
  const last=trace.events.at(-1);
  const fragment=String(text).slice(0,8000);
  const size=new TextEncoder().encode(JSON.stringify(fragment)).length;
  if(trace.size+size>210000||trace.events.length>=1100){
    trace.truncated=true;
    trace.events.push({ms,kind:'event',text:'Review size limit reached. Later activity omitted.'});
    return;
  }
  trace.size+=size;
  if((kind==='user'||kind==='coach')&&last?.kind===kind&&last.text.length+fragment.length<=8000)
    last.text+=fragment;
  else trace.events.push({ms,kind,text:fragment});
}

// Capture diagnostic fields only. Never copy entire tool arguments, IDs, images or results.
export function lookupNote(name,args,response,elapsed){
  const r=response||{};
  const topic=name==='read_records'?args.area:args.kind;
  const result={tool:String(name).slice(0,70),ms:Math.max(0,elapsed),
    fields:Object.keys(r).slice(0,24),status:r.error?'error':r.status||'returned'};
  if(name==='read_records'||name==='search_catalogue'){
    result.topic=String(topic||'').slice(0,40);
    result.period=args.period;
    result.range=[r.from,r.to];
    result.reused=r.already_returned;
    if(topic==='training'){
      result.completed=r.completed;
      result.sessions=r.sessions?.slice(0,12).map(s=>[s.day,s.workout,s.exercises.length]);
      result.comparisons=r.comparisons?.map(c=>c.exercise);
    }
    if(topic==='training'||topic==='exercises'){
      result.search=String(args.query||args.terms||'').slice(0,160);
      result.matches=(r.matches||r.selected_history||[]).slice(0,12).map(e=>e.exercise||e.name);
      result.days=r.programme?.days?.slice(0,7).map(d=>({
        day:d.name,count:d.exercises?.length,fields:Object.keys(d.exercises?.[0]||{}),
        exercises:d.exercises?.slice(0,10).map(e=>e.name)
      }));
      result.historyFields=Object.keys(r.selected_history?.[0]||{});
    }
  }
  if(name==='get_current_workout'){
    result.current=r.exercise?.name;
    result.exerciseFields=Object.keys(r.exercise||{});
    result.hasPrevious=!!r.last_session;
    result.exercises=r.exercises?.slice(0,12).map(e=>e.name);
  }
  return JSON.stringify(result).slice(0,2400);
}

export function reviewPayload(report){
  return {action:'save_review',live_pilot_version:1,consent:'one-call-review-v1',
    lease_id:report.trace.lease,review:{mode:report.mode,events:report.trace.events}};
}
