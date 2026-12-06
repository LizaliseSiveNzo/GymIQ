// Only complete exchanges can be replayed: a null assistant reply without a
// tool call is invalid for the provider and is not useful conversation context.
export function coachHistoryMessages(history) {
  return (Array.isArray(history) ? history : []).slice().reverse()
    .filter(turn=>typeof turn?.prompt==='string' && turn.prompt.trim() && typeof turn?.reply==='string' && turn.reply.trim())
    .flatMap(turn=>[{role:'user',content:turn.prompt},{role:'assistant',content:turn.reply}]);
}
