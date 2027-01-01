import type { Request, Response } from 'express';
import type Stripe from 'stripe';
import { STRIPE_CONFIG } from '../config/env.ts';
import { applyStripeSubscriptionRecord, getStripeClient } from '../services/stripe.ts';
import { serverStore } from '../services/store.ts';

export async function stripeWebhookHandler(req: Request, res: Response): Promise<void> {
  const stripe = getStripeClient();
  const webhookSecret = STRIPE_CONFIG.webhookSecret;

  if (!stripe || !webhookSecret) {
    res.status(503).json({
      code: 'STRIPE_WEBHOOK_NOT_CONFIGURED',
      message: 'Stripe webhook secret or API key is not configured on the server.',
    });
    return;
  }

  const signature = req.headers['stripe-signature'];
  if (!signature || typeof signature !== 'string') {
    res.status(400).json({ code: 'MISSING_SIGNATURE', message: 'Missing Stripe-Signature header.' });
    return;
  }

  let event: Stripe.Event;
  try {
    const rawBody = req.body as Buffer;
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Webhook signature verification failed.';
    serverStore.logError('/api/stripe/webhook', 'INVALID_SIGNATURE', msg);
    res.status(400).json({ code: 'INVALID_SIGNATURE', message: msg });
    return;
  }

  if (serverStore.hasSeenWebhookEvent(event.id)) {
    res.status(200).json({ received: true, duplicate: true });
    return;
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.client_reference_id || session.metadata?.firebaseUserId;
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id;
        if (userId && subscriptionId) {
          const sub = await stripe.subscriptions.retrieve(subscriptionId);
          applyStripeSubscriptionRecord(userId, session.customer_email || '', sub);
        }
        break;
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
        const userId = sub.metadata?.firebaseUserId || serverStore.getUidByStripeCustomer(customerId);
        if (userId) {
          const email = serverStore.getEntitlement(userId).email || '';
          applyStripeSubscriptionRecord(userId, email, sub);
        }
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId =
          typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
        if (customerId) {
          const userId = serverStore.getUidByStripeCustomer(customerId);
          if (userId) {
            const current = serverStore.getEntitlement(userId);
            serverStore.setEntitlement({
              userId,
              email: current.email,
              plan: current.plan,
              status: 'past_due',
              stripeCustomerId: customerId,
              stripeSubscriptionId: current.stripeSubscriptionId,
              currentPeriodEnd: current.currentPeriodEnd,
              cancelAtPeriodEnd: current.cancelAtPeriodEnd,
            });
          }
        }
        break;
      }

      default:
        break;
    }

    serverStore.markWebhookEventSeen(event.id);
    res.status(200).json({ received: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Webhook processing failed.';
    serverStore.logError('/api/stripe/webhook', 'WEBHOOK_ERROR', msg);
    res.status(500).json({ code: 'WEBHOOK_ERROR', message: msg });
  }
}
