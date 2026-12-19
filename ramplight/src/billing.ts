// Stripe Checkout + Billing Portal through Stripe's REST API, plus webhook verification.
// No card data ever reaches this server; plan changes only happen from verified webhooks.

import { config } from './config.ts';
import { one, run } from './db.ts';
import type { User } from './db.ts';
import { PAID_PLANS } from './plans.ts';
import { hmac, safeEqual } from './security.ts';

function encodeForm(params: Record<string, string | number | boolean>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

async function stripe<T>(path: string, params: Record<string, string | number | boolean>): Promise<T> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${config.stripe.secretKey}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: encodeForm(params),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe: ${body.error?.message ?? res.status}`);
  return body;
}

export async function createCheckoutSession(user: User, plan: string, interval: 'month' | 'year'): Promise<string> {
  const price = config.stripe.prices[interval === 'year' ? `${plan}_yearly` : plan] || config.stripe.prices[plan];
  if (!price) throw new Error(`No Stripe price configured for plan ${plan}`);
  const params: Record<string, string | number | boolean> = {
    mode: 'subscription',
    'line_items[0][price]': price,
    'line_items[0][quantity]': 1,
    client_reference_id: String(user.id),
    'metadata[plan]': plan,
    'metadata[user_id]': String(user.id),
    'subscription_data[metadata][plan]': plan,
    'subscription_data[metadata][user_id]': String(user.id),
    allow_promotion_codes: true,
    success_url: `${config.baseUrl}/app/billing?status=success`,
    cancel_url: `${config.baseUrl}/app/billing?status=cancelled`,
  };
  if (user.stripe_customer_id) params.customer = user.stripe_customer_id;
  else params.customer_email = user.email;
  const session = await stripe<{ url: string }>('checkout/sessions', params);
  return session.url;
}

export async function createPortalSession(user: User): Promise<string> {
  if (!user.stripe_customer_id) throw new Error('No billing account yet.');
  const session = await stripe<{ url: string }>('billing_portal/sessions', {
    customer: user.stripe_customer_id,
    return_url: `${config.baseUrl}/app/billing`,
  });
  return session.url;
}

/** Verifies a Stripe-Signature header (v1 scheme) against the raw request body. */
export function verifyStripeSignature(rawBody: string, header: string | undefined, secret: string, toleranceSec = 300, now = Date.now()): boolean {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.split('=') as [string, string]);
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || sigs.length === 0) return false;
  const ts = Number(t);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > toleranceSec) return false;
  const expected = hmac(secret, `${t}.${rawBody}`);
  return sigs.some((s) => safeEqual(s, expected));
}

export function planForPrice(priceId: string | undefined): string | null {
  if (!priceId) return null;
  for (const [key, value] of Object.entries(config.stripe.prices)) if (value && value === priceId) return key.replace(/_yearly$/, '');
  return null;
}

interface StripeEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

/** Applies a verified Stripe event. Returns false when the event was already processed. */
export function handleStripeEvent(event: StripeEvent): boolean {
  const seen = run('INSERT OR IGNORE INTO webhook_events (id, type) VALUES (?, ?)', event.id, event.type);
  if (seen.changes === 0) return false;
  const obj = event.data.object as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

  if (event.type === 'checkout.session.completed') {
    const userId = Number(obj.client_reference_id ?? obj.metadata?.user_id);
    const plan = String(obj.metadata?.plan ?? '');
    if (userId && (PAID_PLANS as readonly string[]).includes(plan)) {
      run(
        `UPDATE users SET plan = ?, plan_status = 'active', stripe_customer_id = COALESCE(?, stripe_customer_id), stripe_subscription_id = COALESCE(?, stripe_subscription_id) WHERE id = ?`,
        plan, obj.customer ? String(obj.customer) : null, obj.subscription ? String(obj.subscription) : null, userId,
      );
    }
    return true;
  }

  if (event.type.startsWith('customer.subscription.')) {
    const user =
      (obj.customer && one<User>('SELECT * FROM users WHERE stripe_customer_id = ?', String(obj.customer))) ||
      (obj.metadata?.user_id && one<User>('SELECT * FROM users WHERE id = ?', Number(obj.metadata.user_id)));
    if (!user) return true;
    const status = String(obj.status ?? 'canceled');
    const plan = planForPrice(obj.items?.data?.[0]?.price?.id) ?? String(obj.metadata?.plan ?? user.plan);
    if (event.type === 'customer.subscription.deleted' || ['canceled', 'incomplete_expired'].includes(status)) {
      run(`UPDATE users SET plan = 'free', plan_status = 'canceled', stripe_subscription_id = NULL WHERE id = ?`, user.id);
    } else {
      run('UPDATE users SET plan = ?, plan_status = ?, stripe_subscription_id = ? WHERE id = ?', plan, status, String(obj.id ?? ''), user.id);
    }
  }
  return true;
}
