// Only a confirmed account created after this ad click is eligible.
// Build from an allowlist. Never serialize a request, user or profile wholesale.
export function registrationEvent(body, user, agent, eventId, now) {
  const created = Date.parse(user.created_at);
  const confirmed = Date.parse(user.email_confirmed_at);
  if (!agent || !eventId || body?.consent !== 'ad-measurement-v1' ||
      typeof body.click !== 'string' || !/^[A-Za-z0-9_-]{8,500}$/.test(body.click) ||
      !Number.isSafeInteger(body.at) || body.at > created || now-body.at > 86400000 ||
      !Number.isFinite(created) || !Number.isFinite(confirmed) || confirmed>now) return null;
  return {
    event_name:'CompleteRegistration', event_time:Math.floor(confirmed/1000),
    event_id:eventId, event_source_url:'https://www.gym-iq.co.za/',
    action_source:'website',
    user_data:{client_user_agent:agent.slice(0,512),fbc:'fb.1.'+body.at+'.'+body.click},
  };
}
