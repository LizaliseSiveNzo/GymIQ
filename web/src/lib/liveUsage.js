// Google reports each completed turn's usage, including its accumulated
// context. Record each turn separately: prior context is billed again.
export function liveUsageCounts(usage) {
  if (!usage) return null;
  const counts={input_text:0,input_audio:0,input_video:0,output_text:0,output_audio:0};
  let incomplete=false;
  function add(details, direction, expected) {
    let total=0;
    if (!Array.isArray(details)) { if (expected>0) incomplete=true; return; }
    for (const item of details) {
      const n=Number(item?.tokenCount);
      if (!Number.isSafeInteger(n)||n<0) { incomplete=true; continue; }
      total+=n;
      const modality=String(item.modality||'').toUpperCase();
      const key=modality==='TEXT'?`${direction}_text`:modality==='AUDIO'?`${direction}_audio`:direction==='input'&&['IMAGE','VIDEO'].includes(modality)?'input_video':null;
      if (key) counts[key]+=n; else if(n) incomplete=true;
    }
    if (Number.isFinite(expected)&&total<expected) incomplete=true;
  }
  add(usage.promptTokensDetails,'input',usage.promptTokenCount);
  add(usage.responseTokensDetails,'output',usage.responseTokenCount);
  if (usage.toolUsePromptTokenCount) {
    // Providers may include tool tokens in the prompt breakdown already;
    // avoid double counting without an authoritative breakdown.
    incomplete=true;
  }
  if (Number.isSafeInteger(usage.thoughtsTokenCount)&&usage.thoughtsTokenCount>0) counts.output_text+=usage.thoughtsTokenCount;
  return {counts,incomplete};
}

