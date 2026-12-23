// Diagnostic signals only. Paid status always comes from verified payment rows.
const recorded = new Set();
export async function recordMilestone(client, userId, step) {
  if (!userId || globalThis.navigator?.globalPrivacyControl) return;
  const key = userId + ':' + step;
  if (recorded.has(key)) return;
  recorded.add(key);
  try {
    const { error } = await client.from('conversion_milestones')
      .upsert({ user_id:userId, step }, { ignoreDuplicates:true });
    if (error) recorded.delete(key);
  } catch { recorded.delete(key); }
}
