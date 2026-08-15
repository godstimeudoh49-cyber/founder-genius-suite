import { supabaseAdmin } from '@/integrations/supabase/client.server';

export async function isPlatformAdminEmail(email: string) {
  if (!email) return null;
  try {
    const { data, error } = await supabaseAdmin.from('platform_admin_allowlist').select('role').eq('email', email).maybeSingle();
    if (error) {
      console.error('allowlist lookup error', error);
      return null;
    }
    return data?.role ?? null;
  } catch (e) {
    console.error('isPlatformAdminEmail error', e);
    return null;
  }
}

export async function requirePlatformAdmin(req: Request) {
  // expects Authorization: Bearer <token>
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) throw new Error('Unauthorized');
  const token = authHeader.replace('Bearer ', '');
  const { data: userResp } = await supabaseAdmin.auth.getUser(token as any);
  const user = userResp?.user ?? null;
  if (!user) throw new Error('Unauthorized');
  const email = (user.email as string) || null;
  const emailVerified = (user.email_confirmed_at || user.confirmed_at) ? true : false;
  if (!email || !emailVerified) throw new Error('Unauthorized');
  const role = await isPlatformAdminEmail(email);
  if (!role) throw new Error('Forbidden');
  return { user, role };
}
