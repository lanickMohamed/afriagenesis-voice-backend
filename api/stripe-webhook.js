/**
 * api/stripe-webhook.js — Vercel Serverless Function
 * POST /api/stripe-webhook
 *
 * Reçoit les événements Stripe et active/désactive les abonnements.
 *
 * Config Stripe Dashboard :
 *   Developers → Webhooks → Add endpoint
 *   URL : https://YOUR_DOMAIN.vercel.app/api/stripe-webhook
 *   Events : checkout.session.completed, customer.subscription.deleted,
 *             invoice.payment_failed, invoice.payment_succeeded
 */

import crypto from 'crypto';

// Stripe webhook signature verification
function verifyStripeSignature(rawBody, signature, secret) {
  if (!secret) return true; // Skip verification if no secret (dev mode)

  const parts = signature.split(',');
  const timestamp = parts.find(p => p.startsWith('t=')).slice(2);
  const signatures = parts.filter(p => p.startsWith('v1=')).map(p => p.slice(3));

  const payload = `${timestamp}.${rawBody}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  return signatures.some(sig => crypto.timingSafeEqual(
    Buffer.from(sig, 'hex'),
    Buffer.from(expectedSig, 'hex')
  ));
}

// Customer state management (in-memory for MVP)
const customers = new Map();

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const signature = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  // Get raw body for signature verification
  const rawBody = JSON.stringify(req.body);

  if (webhookSecret && signature) {
    if (!verifyStripeSignature(rawBody, signature, webhookSecret)) {
      console.error('[stripe-webhook] Invalid signature');
      return res.status(400).json({ error: 'Invalid signature' });
    }
  }

  const event = req.body;
  console.log(`[stripe-webhook] Event: ${event.type}`);

  try {
    switch (event.type) {

      // ── Abonnement créé / essai gratuit démarré ─────────────────────────
      case 'checkout.session.completed': {
        const session = event.data.object;
        const customerId = session.customer;
        const customerEmail = session.customer_details?.email;
        const subscriptionId = session.subscription;

        customers.set(customerId, {
          email: customerEmail,
          subscription_id: subscriptionId,
          status: 'active',
          plan: session.metadata?.plan || 'starter',
          created_at: new Date().toISOString(),
        });

        console.log(`[stripe] ✅ New subscription: ${customerEmail} (${subscriptionId})`);

        // TODO: Envoyer email de bienvenue + credentials
        // TODO: Provisionner le compte dans Vapi
        // TODO: Notifier le CRM (Notion, HubSpot, etc.)

        break;
      }

      // ── Paiement réussi (renouvellement mensuel) ─────────────────────────
      case 'invoice.payment_succeeded': {
        const invoice = event.data.object;
        const customerId = invoice.customer;
        console.log(`[stripe] 💰 Payment succeeded: ${invoice.amount_paid / 100}€ from ${customerId}`);

        if (customers.has(customerId)) {
          customers.get(customerId).last_payment = new Date().toISOString();
        }
        break;
      }

      // ── Paiement échoué ──────────────────────────────────────────────────
      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        const customerId = invoice.customer;
        console.warn(`[stripe] ❌ Payment failed for ${customerId}`);

        if (customers.has(customerId)) {
          customers.get(customerId).status = 'payment_failed';
        }

        // TODO: Envoyer email de relance
        // TODO: Suspendre accès après 3 échecs
        break;
      }

      // ── Abonnement annulé ────────────────────────────────────────────────
      case 'customer.subscription.deleted': {
        const subscription = event.data.object;
        const customerId = subscription.customer;
        console.log(`[stripe] 🔴 Subscription cancelled: ${customerId}`);

        if (customers.has(customerId)) {
          customers.get(customerId).status = 'cancelled';
        }

        // TODO: Révoquer accès Vapi
        // TODO: Envoyer email de confirmation d'annulation
        break;
      }

      // ── Abonnement mis à jour (upgrade/downgrade) ─────────────────────────
      case 'customer.subscription.updated': {
        const subscription = event.data.object;
        console.log(`[stripe] 🔄 Subscription updated: ${subscription.id} → ${subscription.status}`);
        break;
      }

      default:
        console.log(`[stripe-webhook] Unhandled event: ${event.type}`);
    }

    return res.status(200).json({ received: true, event_type: event.type });

  } catch (err) {
    console.error('[stripe-webhook] Error processing event:', err);
    return res.status(500).json({ error: err.message });
  }
}

// Export for admin/debug
export function getCustomers() {
  return Array.from(customers.entries()).map(([id, data]) => ({ id, ...data }));
}
