import { supabaseAdmin } from '@/integrations/supabase/client.server';

/**
 * Billing orchestration helpers for Flutterwave-backed flows.
 * - reconcileSubscription(providerId)
 * - handleRenewal(paymentEvent)
 * - handleCancellation(providerSubscriptionId)
 *
 * These functions assume supplier-side verification has been performed elsewhere and
 * focus on mapping provider events -> application subscription & invoice state.
 */

export async function reconcileSubscriptionByPayment(providerChargeId: string) {
  // Find payment event(s) and reconcile subscription state accordingly
  const { data: payments } = await supabaseAdmin.from('payments').select('*').eq('provider_charge_id', providerChargeId).limit(1);
  const event = payments && payments[0];
  if (!event) throw new Error('Payment event not found');
  if (event.status === 'success') {
    // Ensure subscription is active and period extended
    if (event.subscription_id) {
      const now = new Date();
      const newEnd = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000).toISOString();
      await supabaseAdmin.from('subscriptions').update({ status: 'active', current_period_end: newEnd, external_id: event.provider_charge_id }).eq('id', event.subscription_id);
    }
    // Ensure invoice exists
    const invoiceNumber = `FW-${Date.now().toString().slice(-8)}`;
    await supabaseAdmin.from('invoices').insert({ org_id: event.org_id, number: invoiceNumber, amount: event.amount, status: 'paid', issued_on: new Date().toISOString().slice(0, 10) });
  }
  return { ok: true };
}

export async function handleRenewal(event: any) {
  // event: { provider_charge_id, provider_reference, amount, currency, subscription_id? }
  try {
    // idempotent insert
    await supabaseAdmin.from('payments').insert({
      org_id: event.org_id,
      subscription_id: event.subscription_id ?? null,
      provider: 'flutterwave',
      provider_charge_id: event.provider_charge_id,
      provider_reference: event.provider_reference,
      kind: 'renewal',
      amount: event.amount,
      currency: event.currency ?? 'USD',
      status: 'success',
      raw: event.raw ?? {},
      metadata: { auto: true },
    });

    if (event.subscription_id) {
      const now = new Date();
      const newEnd = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000).toISOString();
      await supabaseAdmin.from('subscriptions').update({ status: 'active', current_period_end: newEnd }).eq('id', event.subscription_id);
    }

    // create invoice
    const invoiceNumber = `FW-${Date.now().toString().slice(-8)}`;
    await supabaseAdmin.from('invoices').insert({ org_id: event.org_id, number: invoiceNumber, amount: event.amount, status: 'paid', issued_on: new Date().toISOString().slice(0, 10) });

    return { ok: true };
  } catch (e) {
    console.error('handleRenewal failed', e);
    throw e;
  }
}

export async function handleCancellation(providerSubscriptionId: string, reason?: string) {
  // Map provider subscription id to our subscriptions.external_id
  const { data: subs } = await supabaseAdmin.from('subscriptions').select('*').eq('external_id', providerSubscriptionId).limit(1);
  const sub = subs && subs[0];
  if (!sub) return { ok: false, reason: 'subscription not found' };
  try {
    await supabaseAdmin.from('subscriptions').update({ status: 'cancelled' }).eq('id', sub.id);
    await supabaseAdmin.from('admin_audit_logs').insert({ admin_id: null, admin_email: null, action: 'billing.subscription_cancelled', target_type: 'subscription', target_id: sub.id, target_label: sub.plan, reason: reason ?? null });
    return { ok: true };
  } catch (e) {
    console.error('handleCancellation failed', e);
    throw e;
  }
}
