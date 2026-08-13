import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { initCheckout } from '@/integrations/flutterwave/client.server';
import { v4 as uuidv4 } from 'uuid';

// Server-only endpoint to initiate a Flutterwave hosted payment link.
// Expects JSON: { orgId, planKey, redirectUrl }
// Returns: { url, paymentLinkId }

export default async function handler(req: Request) {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  try {
    const body = await req.json();
    const { orgId, planKey, redirectUrl } = body;
    // Authenticate user via supabase cookie/authorization header is out of scope here.
    // For now, require an Authorization header with a Supabase JWT and validate server-side.
    const authHeader = req.headers.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) return new Response('Unauthorized', { status: 401 });

    // Validate membership: find org membership by JWT using supabase admin (NOT trusting client)
    const token = authHeader.replace('Bearer ', '');
    const { data: userResp, error: userErr } = await supabaseAdmin.auth.getUser(token as any);
    const userId = userResp?.user?.id ?? null;
    if (!userId) return new Response('Unauthorized', { status: 401 });

    // Verify org membership
    const { data: member } = await supabaseAdmin.from('org_members').select('role').eq('org_id', orgId).eq('user_id', userId).maybeSingle();
    if (!member) return new Response('Forbidden', { status: 403 });

    // Map planKey to platform_plans
    const { data: plan } = await supabaseAdmin.from('platform_plans').select('*').eq('key', planKey).maybeSingle();
    if (!plan) return new Response('Plan not found', { status: 400 });

    const amount = plan.price_monthly ?? 0;
    const currency = plan.currency ?? 'USD';

    // Create provisional payment record (pending)
    const localRef = `fw_${uuidv4()}`;
    const { data: created, error: insErr } = await supabaseAdmin
      .from('payments')
      .insert({ org_id: orgId, provider: 'flutterwave', provider_reference: localRef, kind: 'checkout', amount, currency, status: 'pending', metadata: { plan: planKey, created_by: userId } })
      .select('*')
      .single();
    if (insErr) throw insErr;

    // Initiate provider checkout
    const link = await initCheckout({ amount: Number(amount), currency, tx_ref: localRef, redirect_url: redirectUrl, customer: { email: userResp.user?.email ?? undefined } });

    // Save provider id if available
    const providerId = link?.data?.id ?? null;
    const providerLink = link?.data?.link ?? link?.data?.url ?? null;
    await supabaseAdmin.from('payments').update({ provider_charge_id: providerId, metadata: { ...created.metadata, provider_link: providerLink } }).eq('id', created.id);

    return new Response(JSON.stringify({ url: providerLink, paymentId: created.id }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    console.error('checkout init error', e);
    return new Response(JSON.stringify({ error: e.message ?? 'unknown' }), { status: 500 });
  }
}
