import { supabaseAdmin } from '@/integrations/supabase/client.server';

// POST -> create a decision draft
// GET  -> list decisions for org (requires orgId query param)

export default async function handler(req: Request) {
  if (req.method === 'POST') {
    try {
      const authHeader = req.headers.get('authorization') || '';
      if (!authHeader.startsWith('Bearer ')) return new Response('Unauthorized', { status: 401 });
      const token = authHeader.replace('Bearer ', '');
      const { data: userResp } = await supabaseAdmin.auth.getUser(token as any);
      const userId = userResp?.user?.id ?? null;
      if (!userId) return new Response('Unauthorized', { status: 401 });

      const body = await req.json();
      const { orgId, title, decision_text, context, options, constraints, goal, deadline } = body;
      if (!orgId || !decision_text) return new Response(JSON.stringify({ error: 'orgId and decision_text required' }), { status: 400, headers: { 'Content-Type': 'application/json' } });

      // verify membership
      const { data: member } = await supabaseAdmin.from('org_members').select('role').eq('org_id', orgId).eq('user_id', userId).maybeSingle();
      if (!member) return new Response(JSON.stringify({ error: 'forbidden' }), { status: 403, headers: { 'Content-Type': 'application/json' } });

      const { data } = await supabaseAdmin.from('decisions').insert({ org_id: orgId, owner_id: userId, title: title ?? null, decision_text, context: { provided: context ?? null }, options: options ?? [], constraints: constraints ?? {}, goal: goal ?? null, deadline: deadline ?? null }).select('*').single();

      return new Response(JSON.stringify({ decision: data }), { status: 201, headers: { 'Content-Type': 'application/json' } });
    } catch (e: any) {
      console.error('create decision error', e);
      return new Response(JSON.stringify({ error: e.message ?? 'unknown' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
  }

  if (req.method === 'GET') {
    try {
      const url = new URL(req.url);
      const orgId = url.searchParams.get('orgId');
      const authHeader = req.headers.get('authorization') || '';
      if (!authHeader.startsWith('Bearer ')) return new Response('Unauthorized', { status: 401 });
      const token = authHeader.replace('Bearer ', '');
      const { data: userResp } = await supabaseAdmin.auth.getUser(token as any);
      const userId = userResp?.user?.id ?? null;
      if (!userId) return new Response('Unauthorized', { status: 401 });

      if (!orgId) return new Response(JSON.stringify({ error: 'orgId query param required' }), { status: 400, headers: { 'Content-Type': 'application/json' } });

      // membership check
      const { data: member } = await supabaseAdmin.from('org_members').select('role').eq('org_id', orgId).eq('user_id', userId).maybeSingle();
      if (!member) return new Response(JSON.stringify({ error: 'forbidden' }), { status: 403, headers: { 'Content-Type': 'application/json' } });

      const { data } = await supabaseAdmin.from('decisions').select('*').eq('org_id', orgId).order('created_at', { ascending: false }).limit(100);
      return new Response(JSON.stringify({ decisions: data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch (e: any) {
      console.error('list decisions error', e);
      return new Response(JSON.stringify({ error: e.message ?? 'unknown' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
  }

  return new Response('Method Not Allowed', { status: 405 });
}
