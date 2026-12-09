// Report only verified outcomes; an attempted write is not a successful write.
export function liveChangeOutcome(outcome){
 const messages={applied:'The user confirmed the proposed app change and GymIQ saved it successfully.',discarded:'The user discarded the proposed app change. Nothing was changed.',failed:'The attempted app change failed and was not confirmed as saved. Ask the user to check the app before trying again.'};
 if(!messages[outcome])throw Error('Unknown change outcome');
 return `[GymIQ app update: ${messages[outcome]}]`;
}
export function sendLiveChangeOutcome(session,outcome){
 if(!session)return false;
 try{session.sendRealtimeInput({text:liveChangeOutcome(outcome)});return true;}catch{return false;}
}

