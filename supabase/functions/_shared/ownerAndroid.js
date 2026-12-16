// The destination is derived exclusively from the authenticated user. Never
// accept a user id, storage path or redirect from the browser.
const bucket = 'gymiq-owner-builds';
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff'
};
const fail = status => new Response(null, {status, headers});

export async function serveInstaller(req, authenticate, admin) {
  if (req.method === 'OPTIONS') return fail(204);
  if (req.method !== 'POST') return fail(405);
  try {
    const user = await authenticate(req);
    if (!user?.id) return fail(401);
    const db = admin();
    const access = await db.from('owner_dashboard_access')
      .select('enabled').eq('user_id', user.id).maybeSingle();
    if (access.error) return fail(503);
    if (access.data?.enabled !== true) return fail(403);
    // Cached Account pages have the original checksum and send an empty object.
    const payload = await req.json().catch(() => null);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return fail(400);
    let file;
    switch (payload.version) {
      case undefined: file = 'GymIQ-Health-0.1.0-test.apk'; break;
      case '0.2.0-test': file = 'GymIQ-Health-0.2.0-test.apk'; break;
      case '0.3.0-test': file = 'GymIQ-Health-0.3.0-test.apk'; break;
      case '1.0.1-pilot':
      case '1.0.2-pilot': {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gymiq-owner-choice-v1:' + user.id));
        const owner = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
        if (owner !== 'c7f929b365b871fb686eace606de1b49e978f8ee8854c73b3cba42b3ca025113') return fail(403);
        file = payload.version === '1.0.2-pilot' ? 'GymIQ-1.0.2-pilot.apk' : 'GymIQ-1.0.1-pilot.apk';
        break;
      }
      default: return fail(400);
    }
    const result = await db.storage.from(bucket).download(user.id + '/' + file);
    if (result.error || !result.data) return fail(503);
    return new Response(result.data, {
      headers: {
        ...headers,
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': 'attachment; filename="' + file + '"'
      }
    });
  } catch {
    return fail(503);
  }
}
