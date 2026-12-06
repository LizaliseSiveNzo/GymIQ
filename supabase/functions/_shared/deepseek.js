export const DEEPSEEK_MODELS = ['deepseek-flash', 'deepseek-v4-pro'];
export function deepseekPayload(messages, options = {}) {
  const model = options.model || 'deepseek-flash';
  if (!DEEPSEEK_MODELS.includes(model)) throw Error('DeepSeek model configuration is invalid. Please contact support.');
  return {model, messages, thinking:{type:'disabled'}, stream:false,
    max_tokens:options.maxTokens || 768,
    ...(options.tools ? {tools:options.tools} : {response_format:{type:'json_object'}})};
}
export async function callDeepSeek(key, payload, fetcher = fetch) {
  let response;
  try {
    response = await fetcher('https://api.deepseek.com/chat/completions', {
      method:'POST', headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
      body:JSON.stringify(payload), signal:AbortSignal.timeout(45000),
    });
  } catch {
    console.error('deepseek-request: network or timeout');
    throw Error('DeepSeek could not be reached. Please try again.');
  }
  if (!response.ok) {
    // Status only: never log provider bodies, user prompts or credentials.
    console.error('deepseek-request: HTTP', response.status);
    if (response.status===400) {
      try {
        const body=await response.json();
        const detail=String(body?.error?.message||'').toLowerCase();
        const category=/context.{0,20}(length|window)|too (many|long)|maximum context/.test(detail)?'context_length'
          : /tool.{0,30}(call|schema|param|function)|function.{0,20}(schema|param)/.test(detail)?'tools'
          : /message.{0,30}(role|content|sequence|format)|role.{0,20}message/.test(detail)?'messages'
          : /model/.test(detail)?'model'
          : /parameter|invalid.*(field|argument)/.test(detail)?'parameters':'other';
        console.error('deepseek-request: invalid',category);
        if(category==='tools') {
          const flags=['draft_meal_plan','draft_meal','draft_workout','log_food','schema','parameters','required','properties','items','enum','depth','length','maximum','limit','name','description','type','strict','null','invalid'].filter(flag=>detail.includes(flag));
          console.error('deepseek-request: tool diagnostic',flags.join(',')||'unclassified');
        }
      } catch { console.error('deepseek-request: invalid unknown'); }
    }
    const message=response.status===401||response.status===403 ? 'DeepSeek authentication failed. Please contact support.'
      : response.status===402 ? 'DeepSeek balance is empty. Add credit in your DeepSeek account.'
      : response.status===429 ? 'DeepSeek is busy. Try again shortly.'
      : response.status===400||response.status===404||response.status===422 ? 'DeepSeek rejected the request. Please contact support.'
      : 'DeepSeek is temporarily unavailable.';
    throw Error(message);
  }
  const data = await response.json();
  const choice = data.choices?.[0];
  if (!choice || !['stop','tool_calls'].includes(choice.finish_reason)) throw Error('DeepSeek could not finish this response. Try a shorter request.');
  return {message:choice.message, tokens:Number(data.usage?.total_tokens)||0};
}
