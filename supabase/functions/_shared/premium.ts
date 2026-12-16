import {createClient} from 'npm:@supabase/supabase-js@2.45.0';

// Always resolve entitlements in the caller's session, never from request data.
export async function hasPremium(req: Request): Promise<boolean> {
  const authorization = req.headers.get('Authorization');
  if (!authorization) return false;
  const scoped = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: {headers: {Authorization: authorization}}, auth: {persistSession: false}
  });
  const {data, error} = await scoped.rpc('has_active_membership');
  return !error && data === true;
}
