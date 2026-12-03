// Do not resume from a stale checkpoint while the service says a turn is unsafe.
export function updateLiveResumeHandle(previous, update) {
  if(!update)return previous;
  return update.resumable && typeof update.newHandle==='string' && update.newHandle ? update.newHandle : null;
}

// Retry a resumable call without restarting it or duplicating concurrent attempts.
export function createLiveReconnect({attempt,isActive,onFailure,schedule=setTimeout,cancel=clearTimeout}) {
  let stopped=false,timer=null,attempts=0;
  async function run(){
    timer=null;
    if(stopped||!isActive())return;
    attempts++;
    let connected=false;
    try {connected=await attempt();} catch { /* Retry temporary failures. */ }
    if(stopped||!isActive()||connected)return;
    if(attempts>=3){stopped=true;onFailure();return;}
    timer=schedule(run,attempts*1000);
  }
  return {
    start(){if(!stopped&&!timer&&!attempts)timer=schedule(run,500);},
    stop(){stopped=true;if(timer!==null)cancel(timer);timer=null;},
  };
}

