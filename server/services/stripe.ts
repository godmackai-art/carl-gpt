import Stripe from 'stripe';
import { PLAN_CATALOG, STRIPE_CONFIG } from '../config/env.ts';
import {
  serverStore,
  type PlanType,
  type SubscriptionEntitlement,
  type SubscriptionStatus,
} from './store.ts';

let stripeInstance: Stripe | null = null;
let lastSecretKey = '';

export function getStripeClient(): Stripe | null {
  const key = STRIPE_CONFIG.secretKey;
  if (!key) return null;
  if (!stripeInstance || lastSecretKey !== key) {
    stripeInstance = new Stripe(key);
    lastSecretKey = key;
  }
  return stripeInstance;
}

function mapStripeStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case 'active':
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'past_due':
      return 'past_due';
    case 'canceled':
      return 'canceled';
    case 'unpaid':
      return 'unpaid';
    default:
      return 'inactive';
  }
}

function detectPlanFromSubscription(sub: Stripe.Subscription): PlanType {
  const metaPlan = sub.metadata?.plan;
  if (metaPlan === 'monthly' || metaPlan === 'annual') {
    return metaPlan;
  }
  const item = sub.items.data[0];
  const interval = item?.price?.recurring?.interval;
  if (interval === 'year') return 'annual';
  if (interval === 'month') return 'monthly';
  return 'none';
}

function getPeriodEndIso(sub: Stripe.Subscription): string | null {
  const itemEnd = sub.items?.data?.[0]?.current_period_end;
  const legacyEnd = (sub as unknown as { current_period_end?: number }).current_period_end;
  const epoch = itemEnd || legacyEnd;
  if (!epoch || typeof epoch !== 'number') return null;
  return new Date(epoch * 1000).toISOString();
}

export async function createCheckoutSession(params: {
  userId: string;
  email: string;
  plan: 'monthly' | 'annual';
  successUrl: string;
  cancelUrl: string;
}): Promise<{ url: string; sessionId: string }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('STRIPE_NOT_CONFIGURED');
  }

  const planInfo = PLAN_CATALOG[params.plan];
  const configuredPriceId =
    params.plan === 'monthly' ? STRIPE_CONFIG.priceMonthlyId : STRIPE_CONFIG.priceAnnualId;

  const currentEnt = serverStore.getEntitlement(params.userId);
  let customerId = currentEnt.stripeCustomerId || undefined;

  if (!customerId && params.email) {
    const existingCustomers = await stripe.customers.list({
      email: params.email,
      limit: 1,
    });
    if (existingCustomers.data.length > 0) {
      customerId = existingCustomers.data[0].id;
    } else {
      const created = await stripe.customers.create({
        email: params.email,
        metadata: { firebaseUserId: params.userId },
      });
      customerId = created.id;
    }
  }

  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = configuredPriceId
    ? { price: configuredPriceId, quantity: 1 }
    : {
        price_data: {
          currency: 'usd',
          unit_amount: planInfo.amountCents,
          recurring: { interval: planInfo.interval },
          product_data: {
            name: planInfo.name,
            description: 'Full access to CARL GPT chat, image generation, voice AI, and file understanding.',
          },
        },
        quantity: 1,
      };

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    customer_email: customerId ? undefined : params.email || undefined,
    line_items: [lineItem],
    client_reference_id: params.userId,
    metadata: {
      firebaseUserId: params.userId,
      plan: params.plan,
    },
    subscription_data: {
      metadata: {
        firebaseUserId: params.userId,
        plan: params.plan,
      },
    },
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    allow_promotion_codes: true,
  });

  if (customerId) {
    serverStore.setEntitlement({
      userId: params.userId,
      email: params.email,
      plan: currentEnt.plan,
      status: currentEnt.status,
      stripeCustomerId: customerId,
      stripeSubscriptionId: currentEnt.stripeSubscriptionId,
      currentPeriodEnd: currentEnt.currentPeriodEnd,
      cancelAtPeriodEnd: currentEnt.cancelAtPeriodEnd,
    });
  }

  if (!session.url) {
    throw new Error('Stripe did not return a Checkout URL.');
  }

  return { url: session.url, sessionId: session.id };
}

export async function createBillingPortalSession(params: {
  userId: string;
  returnUrl: string;
}): Promise<{ url: string }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('STRIPE_NOT_CONFIGURED');
  }
  const ent = serverStore.getEntitlement(params.userId);
  if (!ent.stripeCustomerId) {
    throw new Error('NO_STRIPE_CUSTOMER');
  }
  const session = await stripe.billingPortal.sessions.create({
    customer: ent.stripeCustomerId,
    return_url: params.returnUrl,
  });
  return { url: session.url };
}

export function applyStripeSubscriptionRecord(
  userId: string,
  email: string,
  sub: Stripe.Subscription,
): SubscriptionEntitlement {
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  return serverStore.setEntitlement({
    userId,
    email,
    plan: detectPlanFromSubscription(sub),
    status: mapStripeStatus(sub.status),
    stripeCustomerId: customerId,
    stripeSubscriptionId: sub.id,
    currentPeriodEnd: getPeriodEndIso(sub),
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
  });
}

export async function syncUserEntitlementFromStripe(
  userId: string,
  email: string,
): Promise<SubscriptionEntitlement> {
  const current = serverStore.getEntitlement(userId);
  const stripe = getStripeClient();
  if (!stripe) return current;

  try {
    let customerId = current.stripeCustomerId;
    if (!customerId && email) {
      const list = await stripe.customers.list({ email, limit: 1 });
      customerId = list.data[0]?.id || null;
    }
    if (!customerId) return current;

    const subs = await stripe.subscriptions.list({
      customer: customerId,
      status: 'all',
      limit: 5,
    });
    const best =
      subs.data.find((s) => s.status === 'active' || s.status === 'trialing') || subs.data[0];
    if (!best) return current;

    return applyStripeSubscriptionRecord(userId, email, best);
  } catch (err) {
    serverStore.logError(
      'stripe.sync',
      'SYNC_FAILED',
      err instanceof Error ? err.message : 'Unable to sync Stripe subscription.',
    );
    return current;
  }
}

export async function cancelUserStripeSubscription(userId: string): Promise<void> {
  const stripe = getStripeClient();
  const ent = serverStore.getEntitlement(userId);
  if (!stripe || !ent.stripeSubscriptionId) return;
  try {
    await stripe.subscriptions.cancel(ent.stripeSubscriptionId);
  } catch (err) {
    serverStore.logError(
      'stripe.cancel',
      'CANCEL_FAILED',
      err instanceof Error ? err.message : 'Failed to cancel subscription.',
    );
  }
}
